//! The crew consoles: one page, four stations, served from this computer.

use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex};
use std::time::Instant;

use anyhow::Result;
use axum::extract::{ConnectInfo, DefaultBodyLimit, Query, Request, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::json;

use super::Shared;
use super::engine::{COUNTDOWN_S, Engine, LEVELS, Phase, Role, Source, separation};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Act {
    role: Role,
    action: String,
    value: Option<f64>,
    fault_id: Option<u32>,
}

struct Guard {
    shared: Arc<Shared>,
    /// Per address: (window start, requests in window, failed crew codes).
    seen: Mutex<HashMap<IpAddr, (Instant, u32, u32)>>,
}

/// Private, link-local and loopback addresses: the classroom network and this computer.
pub(crate) fn private_peer(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_private() || v4.is_loopback() || v4.is_link_local(),
        IpAddr::V6(v6) => {
            if let Some(v4) = v6.to_ipv4_mapped() {
                return private_peer(IpAddr::V4(v4));
            }
            v6.is_loopback()
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || (v6.segments()[0] & 0xffc0) == 0xfe80
        }
    }
}

/// Host names the console answers to. Anything else is refused, which blocks DNS
/// rebinding: a web page elsewhere can't point its own name at this computer.
pub(crate) fn allowed_host(port: u16, host: &str, lan: bool) -> bool {
    let Some(name) = host.strip_suffix(&format!(":{port}")) else {
        return false;
    };
    if name == "localhost" || name == "127.0.0.1" {
        return true;
    }
    if !lan {
        return false;
    }
    if let Ok(ip) = name.parse::<std::net::Ipv4Addr>() {
        return private_peer(IpAddr::V4(ip));
    }
    // the classroom relay's LAN-only names, resolved on the school's own DNS
    let label_ok = |s: &str| {
        !s.is_empty() && s.len() <= 63 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
    };
    if let Some(sub) = name.strip_suffix(".cubesat.app") {
        return sub.starts_with("classroom-") && label_ok(sub);
    }
    if let Some(sub) = name.strip_suffix(".local") {
        return label_ok(sub);
    }
    false
}

async fn gate(
    State(guard): State<Arc<Guard>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    request: Request,
    next: Next,
) -> Response {
    let shared = &guard.shared;
    let ip = peer.ip();
    let loopback = ip.is_loopback()
        || matches!(ip, IpAddr::V6(v6) if v6.to_ipv4_mapped().is_some_and(|v| v.is_loopback()));
    if !private_peer(ip) || (!shared.lan && !loopback) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let heads: &HeaderMap = request.headers();
    let Some(host) = heads
        .get(header::HOST)
        .and_then(|v| v.to_str().ok())
        .filter(|h| allowed_host(shared.port, h, shared.lan))
    else {
        return (
            StatusCode::FORBIDDEN,
            format!("Open Mission Control at http://127.0.0.1:{}", shared.port),
        )
            .into_response();
    };
    if request.method() == Method::POST
        && heads.get(header::ORIGIN).and_then(|v| v.to_str().ok())
            != Some(format!("http://{host}").as_str())
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    let api = request.uri().path().starts_with("/api/");
    if api {
        let mut seen = guard
            .seen
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if seen.len() > 512 {
            seen.retain(|_, (start, _, _)| start.elapsed().as_secs() < 60);
        }
        let entry = seen.entry(ip).or_insert((Instant::now(), 0, 0));
        if entry.0.elapsed().as_secs() >= 60 {
            *entry = (Instant::now(), 0, entry.2.saturating_sub(5));
        }
        entry.1 += 1;
        // about 20 requests a second per address: polling plus held buttons
        if entry.1 > 1200 {
            return (StatusCode::TOO_MANY_REQUESTS, "Slow down.").into_response();
        }
        if shared.lan && !loopback {
            if entry.2 >= 8 {
                return (
                    StatusCode::TOO_MANY_REQUESTS,
                    "Too many wrong crew codes. Wait a minute.",
                )
                    .into_response();
            }
            let code = heads
                .get("x-crew-code")
                .and_then(|v| v.to_str().ok())
                .unwrap_or("");
            if code != shared.crew_code {
                if !code.is_empty() {
                    entry.2 += 1;
                }
                return (
                    StatusCode::UNAUTHORIZED,
                    "Enter the crew code shown on the station computer.",
                )
                    .into_response();
            }
        }
    }
    let mut response = next.run(request).await;
    let h = response.headers_mut();
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    h.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    h.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    h.insert(
        header::HeaderName::from_static("cross-origin-resource-policy"),
        HeaderValue::from_static("same-origin"),
    );
    h.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static("default-src 'self'; img-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"),
    );
    response
}

fn met(seconds: f64) -> String {
    let sign = if seconds < 0.0 { "-" } else { "+" };
    let s = seconds.abs().round() as i64;
    format!("T{sign}{:02}:{:02}", s / 60, s % 60)
}

pub(crate) fn view(e: &Engine, shared: &Shared) -> serde_json::Value {
    let l = &LEVELS[e.level];
    let (sat_az, sat_el) = e.sat_azel();
    let warp = l.orbit_s / l.pass_s;
    let pass_t = e.t - COUNTDOWN_S;
    let track: Vec<[f64; 2]> = (0..=24)
        .map(|i| {
            let p = f64::from(i) / 24.0;
            let mut span = l.set_az - l.rise_az;
            if span > 180.0 {
                span -= 360.0;
            } else if span < -180.0 {
                span += 360.0;
            }
            [
                (l.rise_az + span * p).rem_euclid(360.0),
                l.max_el * (std::f64::consts::PI * p).sin(),
            ]
        })
        .collect();
    let f = &e.fields;
    let age = e.last_live.map(|t| e.t - t);
    json!({
        "source": match e.source { Source::Sim => "desk simulation", Source::Bench => "hardware bench" },
        "device": shared.device,
        "crew_code": if shared.lan { Some(shared.crew_code.clone()) } else { None },
        "phase": e.phase,
        "level": e.level,
        "levels": LEVELS.iter().enumerate().map(|(i, l)| json!({"name": l.name, "brief": l.brief, "best": e.best[i], "three_star": l.three_star})).collect::<Vec<_>>(),
        "t": e.t,
        "countdown": (COUNTDOWN_S - e.t).max(0.0),
        "progress": e.progress().clamp(0.0, 1.0),
        "met": met(pass_t * warp),
        "warp": (warp * 10.0).round() / 10.0,
        "pass_left": ((1.0 - e.progress()) * l.pass_s).max(0.0),
        "score": e.score,
        "breakdown": e.breakdown,
        "stars": e.stars,
        "lost": e.lost,
        "lesson": if e.phase == Phase::Debrief { Some(l.lesson) } else { None },
        "power": {
            "soc": (e.soc * 10.0).round() / 10.0,
            "safe": e.mode_safe,
            "rate": e.rate_s,
            "heater": e.heater_stuck,
            "detumble": e.detumble,
            "sunlit": e.sunlit(),
            "eclipse": l.eclipse,
        },
        "spin": (e.spin_dps * 10.0).round() / 10.0,
        "target": l.target,
        "over_target": e.over_target(),
        "sky": {
            "sat": [sat_az, sat_el],
            "ant": [e.ant_az, e.ant_el],
            "track": track,
            "error": (separation(sat_az, sat_el, e.ant_az, e.ant_el) * 10.0).round() / 10.0,
            "tolerance": l.tolerance,
            "signal": (e.signal() * 100.0).round() / 100.0,
            "link": e.link_up(),
            "visible": e.visible(),
        },
        "radio": {
            "carrier": e.carrier_khz(),
            "tune": if e.tuned() && !e.faults.iter().any(|f| f.kind == super::engine::Kind::LostLink && f.resolved.is_none()) { e.carrier_khz() } else { e.tune_khz },
            "locked": e.tuned(),
        },
        "faults": e.faults,
        "science": e.science,
        "photo": e.photo,
        "camera": e.camera,
        "go": e.go,
        "log": e.log.iter().rev().take(14).collect::<Vec<_>>(),
        "telemetry": {
            "age": age,
            "mode": f.text("mode"),
            "seq": f.num("seq"),
            "temp_c": f.num("temp_mc").map(|v| v as f64 / 1000.0),
            "light_lux": f.num("light_lux"),
            "pressure_hpa": f.num("pressure_pa").map(|v| v as f64 / 100.0),
            "volt_mv": f.num("volt_mv"),
        },
        "history": e.history.iter().map(|(t, soc, light, temp, spin)| json!([t, soc, light, temp, spin])).collect::<Vec<_>>(),
        "stored": e.stored_recovered,
        "sensors": e.sensors,
        "prompts": e.prompts.iter().rev().take(3).collect::<Vec<_>>(),
    })
}

async fn state(State(guard): State<Arc<Guard>>) -> impl IntoResponse {
    let e = guard.shared.engine();
    Json(view(&e, &guard.shared))
}

async fn act(State(guard): State<Arc<Guard>>, Json(act): Json<Act>) -> Response {
    if act.action.len() > 16 || act.value.is_some_and(|v| !v.is_finite()) {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let mut e = guard.shared.engine();
    match e.act(act.role, &act.action, act.value, act.fault_id) {
        Ok(message) => Json(json!({"ok": true, "message": message})).into_response(),
        Err(message) => (
            StatusCode::CONFLICT,
            Json(json!({"ok": false, "message": message})),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
struct PhotoQuery {
    v: Option<u32>,
}

async fn photo(State(guard): State<Arc<Guard>>, Query(query): Query<PhotoQuery>) -> Response {
    let engine = guard.shared.engine();
    let photo = &engine.photo;
    if photo.jpeg.is_empty() || query.v.is_some_and(|v| v != photo.version) {
        return StatusCode::NOT_FOUND.into_response();
    }
    ([(header::CONTENT_TYPE, "image/jpeg")], photo.jpeg.clone()).into_response()
}

fn asset(body: &'static str, kind: &'static str) -> impl IntoResponse {
    ([(header::CONTENT_TYPE, kind)], body)
}

pub(crate) async fn serve(shared: Arc<Shared>) -> Result<()> {
    let bind: IpAddr = if shared.lan {
        [0, 0, 0, 0].into()
    } else {
        [127, 0, 0, 1].into()
    };
    let listener = tokio::net::TcpListener::bind(SocketAddr::from((bind, shared.port))).await?;
    let guard = Arc::new(Guard {
        shared: shared.clone(),
        seen: Mutex::new(HashMap::new()),
    });
    let app = Router::new()
        .route(
            "/",
            get(|| async { Html(include_str!("../../web/mission/index.html")) }),
        )
        .route(
            "/mission.css",
            get(|| async {
                asset(
                    include_str!("../../web/mission/mission.css"),
                    "text/css; charset=utf-8",
                )
            }),
        )
        .route(
            "/mission.js",
            get(|| async {
                asset(
                    include_str!("../../web/mission/mission.js"),
                    "text/javascript; charset=utf-8",
                )
            }),
        )
        .route("/api/state", get(state))
        .route("/api/act", post(act))
        .route("/api/photo.jpg", get(photo))
        .layer(DefaultBodyLimit::max(512))
        .layer(middleware::from_fn_with_state(guard.clone(), gate))
        .with_state(guard);
    let port = listener.local_addr()?.port();
    println!("Mission Control: http://127.0.0.1:{port}");
    if shared.lan {
        println!(
            "Classroom screens: http://<this computer's LAN address>:{port}  crew code {}",
            shared.crew_code
        );
        println!("Only private addresses are answered. Keep this off any public network.");
    }
    match &shared.device {
        Some(device) => println!("FlatSat: bench CubeSat on {device} (hardware bench)"),
        None => println!(
            "FlatSat: simulated (desk simulation). Add --device /dev/ttyACM0 to fly the bench CubeSat."
        ),
    }
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async {
        let _ = tokio::signal::ctrl_c().await;
    })
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn host_check_blocks_rebinding() {
        assert!(allowed_host(8090, "127.0.0.1:8090", false));
        assert!(allowed_host(8090, "localhost:8090", false));
        assert!(
            !allowed_host(8090, "192.168.1.20:8090", false),
            "LAN names need --lan"
        );
        assert!(allowed_host(8090, "192.168.1.20:8090", true));
        assert!(allowed_host(8090, "10.0.0.5:8090", true));
        assert!(allowed_host(
            8090,
            "classroom-room12.cubesat.app:8090",
            true
        ));
        assert!(allowed_host(8090, "flatsat-pi.local:8090", true));
        assert!(!allowed_host(8090, "8.8.8.8:8090", true));
        assert!(!allowed_host(8090, "evil.example:8090", true));
        assert!(!allowed_host(8090, "relay.cubesat.app:8090", true));
        assert!(!allowed_host(
            8090,
            "classroom-x.cubesat.app.evil.example:8090",
            true
        ));
        assert!(!allowed_host(8090, "127.0.0.1:8091", true));
        assert!(!allowed_host(8090, "127.0.0.1", true));
    }

    #[test]
    fn only_private_peers() {
        for ok in [
            "127.0.0.1",
            "10.1.2.3",
            "172.16.0.9",
            "192.168.0.4",
            "169.254.1.1",
            "::1",
            "fd00::1",
            "fe80::1",
            "::ffff:192.168.1.2",
        ] {
            assert!(private_peer(ok.parse().unwrap()), "{ok}");
        }
        for bad in ["8.8.8.8", "172.32.0.1", "2001:4860::1", "::ffff:8.8.8.8"] {
            assert!(!private_peer(bad.parse().unwrap()), "{bad}");
        }
    }
}
