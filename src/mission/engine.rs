//! Mission Control game rules. Pure and synchronous: the station feeds it the CubeSat's
//! lines and the crew's actions, and asks it what to send and what to show.
//!
//! One level is one pass over the classroom ground station. The crew has four jobs:
//! the flight director (alarms and go/no-go), comms (point the antenna, keep lock),
//! power and attitude (battery, safe mode, detumbling) and payload (readings, the photo,
//! failed sensors). Faults arrive on a schedule, and on the bench some are real: a hand
//! over the light sensor makes eclipse, a spin shows on the gyro, an unplugged cable
//! drops a sensor.

use std::collections::{BTreeMap, VecDeque};

use serde::Serialize;

use super::proto::{self, Downlink, Fields, Uplink};
use super::sim::{SAFE_BELOW_MV, World};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, serde::Deserialize, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Fd,
    Comms,
    Power,
    Payload,
}

impl Role {
    pub fn name(self) -> &'static str {
        match self {
            Self::Fd => "Flight director",
            Self::Comms => "Comms",
            Self::Power => "Power and attitude",
            Self::Payload => "Payload",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    /// The simulated FlatSat (desk simulation).
    Sim,
    /// A bench CubeSat on a serial port (hardware bench).
    Bench,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// A heater stuck on drains the battery; or the battery is simply low.
    LowPower,
    /// A sensor stops answering.
    Dropout,
    /// The FlatSat is spinning.
    Tumble,
    /// The receiver lost lock on the carrier.
    LostLink,
}

impl Kind {
    pub fn owner(self) -> Role {
        match self {
            Self::LowPower | Self::Tumble => Role::Power,
            Self::Dropout => Role::Payload,
            Self::LostLink => Role::Comms,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum When {
    Sun,
    Eclipse,
    Any,
}

pub struct Level {
    pub name: &'static str,
    pub brief: &'static str,
    /// Real seconds the pass lasts on screen, and the orbit seconds it stands for.
    pub pass_s: f64,
    pub orbit_s: f64,
    pub max_el: f64,
    pub rise_az: f64,
    pub set_az: f64,
    /// Fraction of the pass spent in eclipse, as (start, end).
    pub eclipse: Option<(f64, f64)>,
    /// Fraction of the pass when the photo target is under the FlatSat.
    pub target: (f64, f64),
    pub start_soc: f64,
    pub faults: &'static [(f64, Kind)],
    /// Antenna pointing error, degrees, for a full-strength signal.
    pub tolerance: f64,
    pub readings: &'static [When],
    pub three_star: i64,
    pub lesson: &'static str,
}

pub const COUNTDOWN_S: f64 = 8.0;

pub const LEVELS: [Level; 3] = [
    Level {
        name: "First light",
        brief: "A high pass in full sun. Catch the stored data at AOS, take two readings and one photo of the coast.",
        pass_s: 90.0,
        orbit_s: 600.0,
        max_el: 72.0,
        rise_az: 200.0,
        set_az: 20.0,
        eclipse: None,
        target: (0.45, 0.65),
        start_soc: 52.0,
        faults: &[(12.0, Kind::LowPower)],
        tolerance: 15.0,
        readings: &[When::Any, When::Any],
        three_star: 1900,
        lesson: "A 400 km orbit takes about 92.6 minutes, and a pass straight overhead lasts about 10 minutes. That pass was your whole working day with this satellite. FUNcube-1, a 1U CubeSat launched in 2013, sends a telemetry frame every 5 seconds at 1200 bits per second so schools can decode it during a pass.",
    },
    Level {
        name: "Into the shadow",
        brief: "The FlatSat flies into Earth's shadow halfway through. Get a light reading on each side of the line, and the photo before dark.",
        pass_s: 90.0,
        orbit_s: 600.0,
        max_el: 46.0,
        rise_az: 300.0,
        set_az: 120.0,
        eclipse: Some((0.55, 1.01)),
        target: (0.25, 0.45),
        start_soc: 60.0,
        faults: &[(14.0, Kind::Dropout), (48.0, Kind::Tumble)],
        tolerance: 13.0,
        readings: &[When::Sun, When::Eclipse],
        three_star: 2500,
        lesson: "At 400 km a satellite can spend up to about 36 minutes of each orbit in Earth's shadow, running on its battery. FUNcube-1 cuts its beacon from 300 mW to 30 mW in eclipse to save power. A spinning satellite loses power too: its solar panels keep turning away from the Sun, so detumbling comes first.",
    },
    Level {
        name: "Grazing pass",
        brief: "A low pass that starts in the dark with a tired battery. The signal is weak, so the antenna has to be close.",
        pass_s: 80.0,
        orbit_s: 420.0,
        max_el: 19.0,
        rise_az: 250.0,
        set_az: 150.0,
        eclipse: Some((-0.01, 0.35)),
        target: (0.55, 0.75),
        start_soc: 36.0,
        faults: &[
            (8.0, Kind::LowPower),
            (30.0, Kind::LostLink),
            (55.0, Kind::Tumble),
        ],
        tolerance: 10.0,
        readings: &[When::Eclipse, When::Sun, When::Any],
        three_star: 2800,
        lesson: "Low passes are short and far away, so the signal is weaker and the antenna must point closer. The CubeSat Design Specification makes a new CubeSat stay silent for 45 minutes after it leaves the deployer. The first contact is often a pass like this one.",
    },
];

#[derive(Clone, Debug, Serialize)]
pub struct Fault {
    pub id: u32,
    pub kind: Kind,
    pub symptom: String,
    pub started: f64,
    pub assigned: Option<Role>,
    pub assigned_at: Option<f64>,
    pub resolved: Option<f64>,
    /// Procedure steps, in order, with whether each is done.
    pub steps: Vec<(String, bool)>,
    /// True when the station made the fault up because the bench could not (labelled).
    pub injected: bool,
    pub points: i64,
    #[serde(skip)]
    marker: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Lobby,
    Countdown,
    Pass,
    Debrief,
}

#[derive(Clone, Debug, Serialize)]
pub struct LogLine {
    pub t: f64,
    pub who: &'static str,
    pub text: String,
    pub tone: &'static str,
}

#[derive(Clone, Debug, Serialize)]
pub struct Science {
    pub label: String,
    pub when: When,
    pub done: bool,
}

#[derive(Clone, Debug, Serialize, Default)]
pub struct Photo {
    pub state: &'static str,
    pub verdict: String,
    pub attempt_error: Option<&'static str>,
    pub points: i64,
    pub version: u32,
    #[serde(skip)]
    pub jpeg: Vec<u8>,
}

#[derive(Clone, Debug, Serialize)]
pub struct GoRequest {
    pub id: u32,
    pub what: String,
    pub asked: f64,
}

struct Pending {
    order: u64,
    id: u64,
    command: Uplink,
    role: Role,
    sent: f64,
    /// A reply can only earn credit for the alarm being worked on when sent.
    recovery: Option<u32>,
}

/// One telemetry sample for the strip charts: time, battery %, temperature, light, spin.
pub type Sample = (f64, f64, Option<f64>, Option<f64>, f64);

pub struct Engine {
    pub source: Source,
    pub level: usize,
    pub phase: Phase,
    /// Seconds since the countdown started.
    pub t: f64,
    started_ms: Option<u64>,
    last_ms: u64,
    pub score: i64,
    pub breakdown: BTreeMap<&'static str, i64>,
    pub soc: f64,
    pub mode_safe: bool,
    pub rate_s: u8,
    pub heater_stuck: bool,
    pub detumble: bool,
    pub spin_dps: f64,
    spin_model: f64,
    still_since: Option<f64>,
    last_gyro: Option<f64>,
    measured_spin: f64,
    pub ant_az: f64,
    pub ant_el: f64,
    pub tune_khz: f64,
    lock_lost_offset: Option<f64>,
    pub faults: Vec<Fault>,
    next_fault: usize,
    fault_ids: u32,
    pub log: VecDeque<LogLine>,
    pub science: Vec<Science>,
    pub photo: Photo,
    photo_bytes: Option<(usize, u32, Vec<u8>, Vec<bool>)>,
    photo_command: Option<u64>,
    photo_version: u32,
    photo_taken_at: Option<(bool, f64, bool)>,
    pub go: Option<GoRequest>,
    go_ids: u32,
    pending: VecDeque<Pending>,
    next_id: u64,
    // Even numbers order commands across wire tag wrap. Odd numbers mark intervening mode changes.
    mode_order: u64,
    rate_order: u64,
    inventory_order: u64,
    last_cmd: BTreeMap<Role, f64>,
    pub fields: Fields,
    pub last_live: Option<f64>,
    seen_seq: VecDeque<i64>,
    pub stored_recovered: u32,
    sense_reply_until: Option<f64>,
    photo_progress_until: Option<f64>,
    pub sensors: String,
    pub camera: Option<bool>,
    pub history: VecDeque<Sample>,
    present: BTreeMap<&'static str, u32>,
    absent: BTreeMap<&'static str, u32>,
    pub lost: Option<String>,
    pub stars: u8,
    pub best: [u8; 3],
    cycled_after: Option<f64>,
    rng: u64,
    pub prompts: Vec<String>,
    pending_out: Vec<String>,
    link_since: Option<f64>,
    aos_sent: Option<f64>,
    pub aos_done: bool,
}

const ROLE_COOLDOWN_S: f64 = 0.7;
const REPLY_TIMEOUT_S: f64 = 4.0;
const LIGHT_SUN_LUX: i64 = 40;

fn wrap(a: f64) -> f64 {
    a.rem_euclid(360.0)
}

/// Angle between two (azimuth, elevation) directions, degrees.
pub fn separation(az1: f64, el1: f64, az2: f64, el2: f64) -> f64 {
    let (a1, e1, a2, e2) = (
        az1.to_radians(),
        el1.to_radians(),
        az2.to_radians(),
        el2.to_radians(),
    );
    let c = e1.sin() * e2.sin() + e1.cos() * e2.cos() * (a1 - a2).cos();
    c.clamp(-1.0, 1.0).acos().to_degrees()
}

impl Engine {
    pub fn new(source: Source, seed: u64) -> Self {
        let mut e = Self {
            source,
            level: 0,
            phase: Phase::Lobby,
            t: 0.0,
            started_ms: None,
            last_ms: 0,
            score: 0,
            breakdown: BTreeMap::new(),
            soc: 60.0,
            mode_safe: false,
            rate_s: 1,
            heater_stuck: false,
            detumble: false,
            spin_dps: 0.0,
            spin_model: 0.4,
            still_since: None,
            last_gyro: None,
            measured_spin: 0.0,
            ant_az: 180.0,
            ant_el: 10.0,
            tune_khz: 0.0,
            lock_lost_offset: None,
            faults: vec![],
            next_fault: 0,
            fault_ids: 0,
            log: VecDeque::new(),
            science: vec![],
            photo: Photo::default(),
            photo_bytes: None,
            photo_command: None,
            photo_version: 0,
            photo_taken_at: None,
            go: None,
            go_ids: 0,
            pending: VecDeque::new(),
            mode_order: 0,
            rate_order: 0,
            inventory_order: 0,
            next_id: 1 + seed % 900_000,
            last_cmd: BTreeMap::new(),
            fields: Fields::default(),
            last_live: None,
            seen_seq: VecDeque::new(),
            stored_recovered: 0,
            sense_reply_until: None,
            photo_progress_until: None,
            sensors: String::new(),
            camera: None,
            history: VecDeque::new(),
            present: BTreeMap::new(),
            absent: BTreeMap::new(),
            lost: None,
            stars: 0,
            best: [0; 3],
            cycled_after: None,
            rng: seed | 1,
            prompts: vec![],
            pending_out: vec![],
            link_since: None,
            aos_sent: None,
            aos_done: false,
        };
        e.reset(0);
        e
    }

    fn lvl(&self) -> &'static Level {
        &LEVELS[self.level]
    }

    fn random(&mut self) -> f64 {
        self.rng ^= self.rng << 13;
        self.rng ^= self.rng >> 7;
        self.rng ^= self.rng << 17;
        (self.rng % 10_000) as f64 / 10_000.0
    }

    fn note(&mut self, who: &'static str, text: impl Into<String>, tone: &'static str) {
        if self.log.len() == 40 {
            self.log.pop_front();
        }
        let t = self.t;
        self.log.push_back(LogLine {
            t,
            who,
            text: text.into(),
            tone,
        });
    }

    fn add(&mut self, what: &'static str, points: i64) {
        self.score += points;
        *self.breakdown.entry(what).or_default() += points;
    }

    fn reset(&mut self, level: usize) {
        let l = &LEVELS[level];
        self.level = level;
        self.phase = Phase::Lobby;
        self.t = 0.0;
        self.started_ms = None;
        self.score = 0;
        self.breakdown.clear();
        self.soc = l.start_soc;
        self.heater_stuck = false;
        self.detumble = false;
        self.spin_model = 0.4;
        self.last_gyro = None;
        self.measured_spin = 0.0;
        self.still_since = None;
        self.ant_az = wrap(l.rise_az + 40.0);
        self.ant_el = 30.0;
        self.tune_khz = 0.0;
        self.lock_lost_offset = None;
        self.faults.clear();
        self.next_fault = 0;
        self.log.clear();
        self.science = l
            .readings
            .iter()
            .map(|w| Science {
                label: match w {
                    When::Sun => "Light reading in sunlight".into(),
                    When::Eclipse => "Light reading in eclipse".into(),
                    When::Any => "Sensor reading".into(),
                },
                when: *w,
                done: false,
            })
            .collect();
        self.photo = Photo {
            state: "none",
            ..Photo::default()
        };
        self.photo_bytes = None;
        self.photo_taken_at = None;
        self.go = None;
        self.pending.clear();
        self.pending_out.clear();
        self.photo_command = None;
        self.fields = Fields::default();
        self.spin_dps = 0.0;
        self.present.clear();
        self.absent.clear();
        self.last_live = None;
        self.seen_seq.clear();
        self.stored_recovered = 0;
        self.sense_reply_until = None;
        self.photo_progress_until = None;
        self.last_cmd.clear();
        self.history.clear();
        self.lost = None;
        self.stars = 0;
        self.cycled_after = None;
        self.prompts.clear();
        self.link_since = None;
        self.aos_sent = None;
        self.aos_done = false;
    }

    // ---- geometry -----------------------------------------------------------------

    /// Pass progress 0..1 (negative during the countdown).
    pub fn progress(&self) -> f64 {
        (self.t - COUNTDOWN_S) / self.lvl().pass_s
    }

    pub fn sat_azel(&self) -> (f64, f64) {
        let l = self.lvl();
        let p = self.progress().clamp(0.0, 1.0);
        let mut span = l.set_az - l.rise_az;
        if span > 180.0 {
            span -= 360.0;
        } else if span < -180.0 {
            span += 360.0;
        }
        (
            wrap(l.rise_az + span * p),
            l.max_el * (std::f64::consts::PI * p).sin(),
        )
    }

    pub fn pointing_error(&self) -> f64 {
        let (az, el) = self.sat_azel();
        separation(az, el, self.ant_az, self.ant_el)
    }

    /// Doppler offset of the carrier, kHz: about +10 kHz at rise to -10 kHz at set for a
    /// 437 MHz downlink from a 7.6 km/s satellite.
    pub fn doppler_khz(&self) -> f64 {
        let p = self.progress().clamp(0.0, 1.0);
        let l = self.lvl();
        let scale = 0.55 + 0.45 * (l.max_el / 90.0);
        10.0 * scale * ((std::f64::consts::PI * p).cos())
    }

    pub fn carrier_khz(&self) -> f64 {
        self.doppler_khz() + self.lock_lost_offset.unwrap_or(0.0)
    }

    pub fn tuned(&self) -> bool {
        self.lock_lost_offset.is_none() || (self.tune_khz - self.carrier_khz()).abs() <= 1.0
    }

    pub fn sunlit_model(&self) -> bool {
        let p = self.progress();
        match self.lvl().eclipse {
            Some((a, b)) => !(p >= a && p < b),
            None => true,
        }
    }

    /// Sunlit as the FlatSat sees it: on the bench with a light sensor, a hand over the
    /// sensor is eclipse.
    pub fn sunlit(&self) -> bool {
        self.sunlit_for(&self.fields)
    }

    fn sunlit_for(&self, fields: &Fields) -> bool {
        if self.source == Source::Bench
            && let Some(lux) = fields.num("light_lux")
            && self.last_live.is_some_and(|t| self.t - t < 5.0)
        {
            return lux >= LIGHT_SUN_LUX;
        }
        self.sunlit_model()
    }

    pub fn over_target(&self) -> bool {
        let p = self.progress();
        let (a, b) = self.lvl().target;
        p >= a && p <= b
    }

    /// The satellite is above the horizon.
    pub fn visible(&self) -> bool {
        self.phase == Phase::Pass
    }

    /// Frames can cross: in view, antenna close enough, receiver locked.
    pub fn link_up(&self) -> bool {
        self.visible() && self.pointing_error() <= 2.0 * self.lvl().tolerance && self.tuned()
    }

    /// Signal quality 0..1 for the display and the fade model.
    pub fn signal(&self) -> f64 {
        if !self.visible() || !self.tuned() {
            return 0.0;
        }
        let tol = self.lvl().tolerance;
        let err = self.pointing_error();
        let elev = (self.sat_azel().1 / 90.0).clamp(0.0, 1.0);
        let base = 0.55 + 0.45 * elev.sqrt();
        if err <= tol {
            base
        } else if err <= 2.0 * tol {
            base * (1.0 - (err - tol) / tol) * 0.7
        } else {
            0.0
        }
    }

    pub fn world(&self) -> World {
        World {
            sunlit: self.sunlit_model(),
            battery_mv: (3300.0 + self.soc.clamp(0.0, 100.0) * 9.0) as u32,
            spin_dps: self.spin_model,
            failed: self
                .faults
                .iter()
                .find(|f| {
                    f.kind == Kind::Dropout
                        && f.resolved.is_none()
                        && f.marker >= 0.0
                        && f.injected_or_sim(self.source)
                })
                .map(|_| "light"),
            over_target: self.over_target(),
        }
    }

    // ---- crew actions -------------------------------------------------------------

    fn cooldown(&mut self, role: Role) -> Result<(), String> {
        let t = self.t;
        if let Some(last) = self.last_cmd.get(&role)
            && t - last < ROLE_COOLDOWN_S
        {
            return Err("One command at a time. Wait for the reply.".into());
        }
        self.last_cmd.insert(role, t);
        Ok(())
    }

    fn send(&mut self, role: Role, command: Uplink) -> Result<u64, String> {
        if self.phase != Phase::Pass {
            return Err("No contact. Wait for AOS.".into());
        }
        if self.pending.len() >= 4 {
            return Err("Four commands are waiting for replies. Wait a moment.".into());
        }
        let id = self.next_id;
        self.next_id += 1;
        let line = command
            .line(id)
            .ok_or("That value is outside the allowed range.")?;
        self.pending_out.push(line.clone());
        let t = self.t;
        let recovery = match command {
            Uplink::Ping if self.tuned() => Some(Kind::LostLink),
            Uplink::Status => Some(Kind::Dropout),
            _ => None,
        }
        .and_then(|kind| {
            self.faults
                .iter()
                .find(|f| f.kind == kind && f.assigned.is_some() && f.resolved.is_none())
                .map(|f| f.id)
        });
        self.pending.push_back(Pending {
            order: id * 2,
            id: id % 1_000_000,
            command,
            role,
            sent: t,
            recovery,
        });
        self.note(role_short(role), format!("Sent {line}"), "cmd");
        Ok(id % 1_000_000)
    }

    /// One crew action. Returns a short message for the player, or an error to show.
    pub fn act(
        &mut self,
        role: Role,
        action: &str,
        value: Option<f64>,
        fault_id: Option<u32>,
    ) -> Result<String, String> {
        match (role, action) {
            (Role::Fd, "start") => {
                let level = value.map_or(self.level, |v| (v as usize).min(LEVELS.len() - 1));
                if self.phase != Phase::Lobby && self.phase != Phase::Debrief {
                    return Err("A pass is already running.".into());
                }
                self.reset(level);
                self.phase = Phase::Countdown;
                self.started_ms = None;
                let name = self.lvl().name;
                self.note(
                    "FD",
                    format!("Pass {}: {name}. AOS in 8 seconds.", level + 1),
                    "info",
                );
                return Ok("Countdown started.".into());
            }
            (Role::Fd, "abort") => {
                if self.phase == Phase::Countdown || self.phase == Phase::Pass {
                    self.finish(Some("Pass stopped by the flight director.".into()));
                }
                return Ok("Pass stopped.".into());
            }
            (Role::Fd, "assign") => {
                if self.phase != Phase::Pass {
                    return Err("Alarms can only be assigned during the pass.".into());
                }
                let id = fault_id.ok_or("Pick an alarm.")?;
                let target = match value {
                    Some(1.0) => Role::Comms,
                    Some(2.0) => Role::Power,
                    Some(3.0) => Role::Payload,
                    _ => return Err("Pick a station.".into()),
                };
                let t = self.t;
                let Some(index) = self
                    .faults
                    .iter()
                    .position(|f| f.id == id && f.assigned.is_none() && f.resolved.is_none())
                else {
                    return Err("That alarm is no longer waiting.".into());
                };
                let kind = self.faults[index].kind;
                if kind.owner() != target {
                    self.add("Wrong station", -100);
                    self.note(
                        "FD",
                        format!("{} says it is not theirs.", target.name()),
                        "bad",
                    );
                    return Err(format!(
                        "{} can't fix that one. Read the symptom again.",
                        target.name()
                    ));
                }
                let quick = t - self.faults[index].started <= 5.0;
                self.faults[index].assigned = Some(target);
                self.faults[index].assigned_at = Some(t);
                if quick {
                    self.add("Fast alarm calls", 100);
                }
                self.note("FD", format!("Alarm to {}.", target.name()), "info");
                return Ok(if quick {
                    "Assigned within 5 s: +100".into()
                } else {
                    "Assigned.".into()
                });
            }
            (Role::Fd, "go") | (Role::Fd, "nogo") => {
                let Some(request) = self.go.as_ref() else {
                    return Err("Nothing is waiting for a decision.".into());
                };
                if value != Some(f64::from(request.id)) {
                    return Err("That photo request is no longer waiting.".into());
                }
                if action == "nogo" {
                    let message = format!("NO-GO: {}", request.what);
                    self.go = None;
                    self.note("FD", message, "info");
                    return Ok("No-go given.".into());
                }
                let message = format!("GO: {}", request.what);
                self.send(Role::Payload, Uplink::Photo)?;
                self.go = None;
                self.note("FD", message, "good");
                let (over, sunlit) = (self.over_target(), self.sunlit());
                self.photo_taken_at = Some((over, self.spin_dps, sunlit));
                self.photo.state = "taking";
                self.photo.attempt_error = None;
                self.soc -= 3.0;
                return Ok("Photo command sent.".into());
            }
            _ => {}
        }
        if self.phase == Phase::Debrief || self.phase == Phase::Lobby {
            return Err("Wait for the flight director to start the pass.".into());
        }
        match (role, action) {
            (Role::Comms, "az") => {
                let step = value.unwrap_or(0.0).clamp(-10.0, 10.0);
                self.ant_az = wrap(self.ant_az + step);
                Ok(String::new())
            }
            (Role::Comms, "el") => {
                let step = value.unwrap_or(0.0).clamp(-10.0, 10.0);
                self.ant_el = (self.ant_el + step).clamp(0.0, 90.0);
                Ok(String::new())
            }
            (Role::Comms, "tune") => {
                let step = value.unwrap_or(0.0).clamp(-2.0, 2.0);
                self.tune_khz = (self.tune_khz + step).clamp(-20.0, 20.0);
                Ok(String::new())
            }
            (Role::Comms, "ping") => {
                self.cooldown(role)?;
                self.send(role, Uplink::Ping)?;
                Ok("PING sent.".into())
            }
            (Role::Payload, "status") | (Role::Comms, "status") => {
                self.cooldown(role)?;
                self.send(role, Uplink::Status)?;
                Ok("STATUS sent.".into())
            }
            (Role::Power, "safe") => {
                self.cooldown(role)?;
                self.send(role, Uplink::Safe)?;
                Ok("SAFE sent.".into())
            }
            (Role::Power, "nominal") => {
                self.cooldown(role)?;
                if self.source == Source::Bench && self.soc < Self::soc_for_mv(SAFE_BELOW_MV) {
                    self.note(
                        "PWR",
                        "NOMINAL held back: the modelled battery is below 28%.",
                        "bad",
                    );
                    return Err("Battery still low. Charge to 28% first.".into());
                }
                self.send(role, Uplink::Nominal)?;
                Ok("NOMINAL sent.".into())
            }
            (Role::Power, "rate") => {
                self.cooldown(role)?;
                let s = value.unwrap_or(0.0) as u8;
                if !proto::RATES.contains(&s) {
                    return Err("Pick 1, 5 or 10 seconds.".into());
                }
                self.send(role, Uplink::Rate(s))?;
                Ok(format!("RATE {s} sent."))
            }
            (Role::Power, "detumble") => {
                if self.detumble {
                    self.update_tumble_steps(true);
                }
                self.detumble = !self.detumble;
                self.still_since = None;
                if self.detumble {
                    self.update_tumble_steps(false);
                    self.note(
                        "PWR",
                        "Detumble on: magnetorquers fighting the spin (modelled).",
                        "cmd",
                    );
                    if self.source == Source::Bench {
                        self.prompts
                            .push("Power: hold the FlatSat still and set it flat.".into());
                    }
                } else {
                    self.note("PWR", "Detumble off.", "cmd");
                }
                Ok(if self.detumble {
                    "Detumble on.".into()
                } else {
                    "Detumble off.".into()
                })
            }
            (Role::Payload, "sense") => {
                self.cooldown(role)?;
                self.send(role, Uplink::Sense)?;
                Ok("SENSE sent.".into())
            }
            (Role::Payload, "photo") => {
                if self.camera == Some(false) {
                    return Err("This board has no camera.".into());
                }
                if self.photo.state == "taking" || self.photo.state == "downlinking" {
                    return Err("A photo is already on its way.".into());
                }
                if self.go.is_some() {
                    return Err("Waiting for the flight director.".into());
                }
                self.go_ids += 1;
                let id = self.go_ids;
                let t = self.t;
                self.go = Some(GoRequest {
                    id,
                    what: "Payload asks to take the photo (3% battery)".into(),
                    asked: t,
                });
                self.note("PAY", "Requested GO for the photo.", "info");
                Ok("Asked the flight director for GO.".into())
            }
            (Role::Payload, "flag") => {
                let Some(f) = self
                    .faults
                    .iter_mut()
                    .find(|f| f.kind == Kind::Dropout && f.resolved.is_none())
                else {
                    return Err("No sensor fault to flag.".into());
                };
                if f.assigned.is_none() {
                    return Err("Wait for the flight director to give you the alarm.".into());
                }
                f.steps[1].1 = true;
                self.note(
                    "PAY",
                    "Readings since the dropout flagged as suspect.",
                    "info",
                );
                Ok("Data flagged.".into())
            }
            _ => Err("That station can't do that.".into()),
        }
    }

    fn soc_for_mv(mv: u32) -> f64 {
        (f64::from(mv) - 3300.0) / 9.0
    }

    // ---- lines from the CubeSat ---------------------------------------------------

    /// A line that reached the ground. `fade` is a 0..1 random draw for the fade model.
    pub fn on_line(&mut self, line: &str) {
        if self.phase != Phase::Pass {
            return;
        }
        let sig = self.signal();
        let tol = self.lvl().tolerance;
        if self.pointing_error() > tol && self.random() > sig.max(0.15) {
            return; // faded out on the way down
        }
        let mask = self.source == Source::Bench
            && self.faults.iter().any(|f| {
                f.kind == Kind::Dropout && f.injected && f.resolved.is_none() && f.marker >= 0.0
            });
        match proto::parse(line) {
            Downlink::Live(mut f) => {
                if mask {
                    f.0.remove("light_lux");
                }
                self.live(f)
            }
            Downlink::Stored(f) => {
                if let Some(seq) = f.num("seq")
                    && !self.seen_seq.contains(&seq)
                {
                    self.seen(seq);
                    self.stored_recovered += 1;
                    self.add("Stored data recovered", 20);
                }
            }
            Downlink::Ack {
                id,
                command,
                mut fields,
            } => {
                if mask && let Some(list) = fields.0.get_mut("sensors") {
                    *list = list
                        .split(',')
                        .filter(|s| *s != "light")
                        .collect::<Vec<_>>()
                        .join(",");
                }
                self.ack(id, &command, &fields)
            }
            Downlink::Nak {
                id: None, command, ..
            } if command == "AOS" && self.aos_sent.is_some() => self.aos_done = true,
            Downlink::Nak { id, command, why } => {
                let Some(refused) = self.settle(id, &command) else {
                    self.note("SAT", format!("Ignored unmatched NAK {command}"), "info");
                    return;
                };
                if matches!(refused.command, Uplink::Downlink | Uplink::Photo) {
                    self.cancel_photo(
                        "The photo attempt failed. Try again while the link is strong.",
                    );
                }
                self.add("Refused commands", -25);
                self.note("SAT", format!("NAK {command}: {why}"), "bad");
                if command == "PHOTO"
                    && (why.contains("no camera")
                        || why.contains("unknown")
                        || why.contains("camera not found"))
                {
                    self.camera = Some(false);
                }
            }
            Downlink::Event(f, kind) => {
                if kind == "AOS" {
                    self.aos_done = true;
                    self.note(
                        "SAT",
                        format!(
                            "AOS. {} stored readings coming down.",
                            f.num("stored").unwrap_or(0)
                        ),
                        "good",
                    );
                }
                if let Some(mode) = f.text("mode") {
                    self.set_mode(mode == "SAFE", f.text("reason").unwrap_or(""));
                }
            }
            Downlink::Beacon(f) => {
                if let Some(mode) = f.text("mode") {
                    self.set_mode(mode == "SAFE", "");
                }
            }
            Downlink::ImageBegin { id, bytes, crc32 }
                if self.photo_command == Some(id) && self.photo_bytes.is_none() =>
            {
                // Receiving the matching image also proves DOWNLINK was heard.
                self.settle(Some(id), "DOWNLINK");
                self.photo_bytes = Some((bytes, crc32, vec![0; bytes], vec![false; bytes]));
                self.photo_progress_until = Some(self.t + REPLY_TIMEOUT_S);
                self.photo.state = "downlinking";
            }
            Downlink::ImageChunk { offset, data } => {
                if let Some((bytes, _, buf, received)) = &mut self.photo_bytes
                    && offset
                        .checked_add(data.len())
                        .is_some_and(|end| end <= *bytes)
                {
                    let end = offset + data.len();
                    if received[offset..end].iter().any(|seen| !seen) {
                        self.photo_progress_until = Some(self.t + REPLY_TIMEOUT_S);
                    }
                    received[offset..end].fill(true);
                    buf[offset..end].copy_from_slice(&data);
                }
            }
            Downlink::ImageBegin { .. } => {}
            Downlink::ImageEnd => self.photo_done(),
            Downlink::Note(text) => {
                if !text.is_empty() {
                    self.note("SAT", text, "note");
                }
            }
        }
    }

    fn seen(&mut self, seq: i64) {
        if self.seen_seq.len() == 256 {
            self.seen_seq.pop_front();
        }
        self.seen_seq.push_back(seq);
    }

    fn set_mode(&mut self, safe: bool, reason: &str) {
        if safe != self.mode_safe {
            self.apply_mode(safe, reason, self.next_id * 2 - 1);
        } else {
            self.apply_mode(safe, reason, self.mode_order);
        }
    }

    fn apply_mode(&mut self, safe: bool, reason: &str, order: u64) {
        if order < self.mode_order {
            return;
        }
        self.mode_order = order;
        // Safe mode sheds the stuck heater whenever the craft reports SAFE, even if it was
        // already in SAFE when the heater stuck.
        if safe && self.heater_stuck {
            self.heater_stuck = false;
            self.note("PWR", "Safe mode shed the stuck heater.", "good");
        }
        if safe != self.mode_safe {
            self.mode_safe = safe;
            if order >= self.rate_order {
                self.rate_order = order;
                self.rate_s = if safe { 10 } else { 1 };
            }
            if safe {
                if reason == "rail_low" {
                    self.note("SAT", "The FlatSat put itself in SAFE: rail low.", "bad");
                }
                if self
                    .faults
                    .iter()
                    .any(|f| f.kind == Kind::Dropout && f.resolved.is_none() && f.steps[0].1)
                {
                    self.cycled_after = Some(self.t);
                }
            } else {
                if let Some(t) = self.cycled_after.take()
                    && let Some(f) = self
                        .faults
                        .iter_mut()
                        .find(|f| f.kind == Kind::Dropout && f.resolved.is_none() && f.marker <= t)
                    && f.injected_or_sim(self.source)
                {
                    f.marker = -1.0; // the power cycle cleared it; the next reading confirms
                }
            }
            for f in self
                .faults
                .iter_mut()
                .filter(|f| f.kind == Kind::LowPower && f.resolved.is_none())
            {
                if safe {
                    f.steps[0].1 = true;
                }
            }
        }
    }

    fn live(&mut self, mut f: Fields) {
        // Share the bridge's measurement limits for scoring, charts and fault recovery.
        for field in crate::bridge::FIELDS {
            if !f
                .num(field.key)
                .is_some_and(|v| (field.min..=field.max).contains(&v))
            {
                f.0.remove(field.key);
            }
        }
        let seq = f.num("seq");
        if let Some(seq) = seq {
            if self.seen_seq.contains(&seq) {
                return;
            }
            self.seen(seq);
        }
        let t = self.t;
        self.last_live = Some(t);
        self.add("Telemetry frames", 5);
        if let Some(mode) = f.text("mode") {
            self.set_mode(mode == "SAFE", "");
        }
        for key in ["light_lux", "temp_mc"] {
            let k: &'static str = key;
            if f.has(k) {
                *self.present.entry(k).or_default() += 1;
                self.absent.insert(k, 0);
            } else if self.present.get(k).copied().unwrap_or(0) > 2 {
                *self.absent.entry(k).or_default() += 1;
            }
        }
        let gyro = ["gx_mdps", "gy_mdps", "gz_mdps"]
            .iter()
            .filter_map(|k| f.num(k))
            .map(|v| (v as f64 / 1000.0).abs())
            .fold(None, |m: Option<f64>, v| Some(m.map_or(v, |m| m.max(v))));
        if let Some(g) = gyro {
            self.spin_dps = g;
            self.measured_spin = g;
            if self.source == Source::Bench {
                if self
                    .last_gyro
                    .is_none_or(|previous| t - previous > f64::from(self.rate_s) + 0.5)
                    || g >= 3.0
                {
                    self.still_since = None;
                }
                if g < 3.0 {
                    self.still_since.get_or_insert(t);
                }
                self.last_gyro = Some(t);
                // A measured tumble takes priority over a scripted one, even if
                // the crew spins the board in response to the station's prompt.
                if g > 20.0 {
                    if let Some(f) = self
                        .faults
                        .iter_mut()
                        .find(|f| f.kind == Kind::Tumble && f.resolved.is_none())
                    {
                        if f.injected {
                            f.injected = false;
                            self.spin_model = 0.4;
                        }
                        f.steps[1].1 = false;
                        f.steps[2].1 = false;
                    } else {
                        self.raise_real(Kind::Tumble);
                    }
                }
            }
        }
        if self.history.len() == 120 {
            self.history.pop_front();
        }
        let light = f.num("light_lux").map(|v| v as f64);
        let temp = f.num("temp_mc").map(|v| v as f64 / 1000.0);
        self.history
            .push_back((t, self.soc, light, temp, self.spin_dps));
        if self
            .sense_reply_until
            .take()
            .is_some_and(|until| self.t <= until)
        {
            self.science_reading(&f);
        }
        self.fields = f;
    }

    fn science_reading(&mut self, f: &Fields) {
        let sunlit = self.sunlit_for(f);
        let has_light = f.has("light_lux");
        let has_any = has_light || f.has("temp_mc");
        if !has_any || (!has_light && !self.lvl().readings.contains(&When::Any)) {
            return;
        }
        let dropout = self
            .faults
            .iter()
            .any(|x| x.kind == Kind::Dropout && x.resolved.is_none());
        let slot = self.science.iter().position(|s| {
            !s.done
                && match s.when {
                    When::Sun => has_light && sunlit,
                    When::Eclipse => has_light && !sunlit,
                    When::Any => has_any,
                }
        });
        match slot {
            Some(i) if !dropout || has_light => {
                self.science[i].done = true;
                self.add("Science readings", 150);
                let label = self.science[i].label.clone();
                self.note("PAY", format!("{label}: got it."), "good");
            }
            _ => {
                self.add("Science readings", 10);
            }
        }
    }

    fn settle(&mut self, id: Option<u64>, command: &str) -> Option<Pending> {
        let id = id?;
        let index = self
            .pending
            .iter()
            .position(|p| p.id == id && p.command.word() == command)?;
        self.pending.remove(index)
    }

    fn ack(&mut self, id: Option<u64>, command: &str, fields: &Fields) {
        let Some(pending) = self.settle(id, command) else {
            return;
        };
        match command {
            "PING" => {
                self.note("SAT", "ACK PING", "good");
                if self.tuned()
                    && let Some(f) = self
                        .faults
                        .iter_mut()
                        .find(|f| Some(f.id) == pending.recovery && f.resolved.is_none())
                {
                    f.steps[1].1 = true;
                }
            }
            "STATUS" => {
                if let Some(mode @ ("SAFE" | "NOMINAL")) = fields.text("mode") {
                    self.apply_mode(mode == "SAFE", "status", pending.order);
                }
                if pending.order >= self.rate_order
                    && let Some(ms @ 1000..=60000) = fields.num("rate_ms")
                {
                    self.rate_order = pending.order;
                    self.rate_s = (ms / 1000) as u8;
                }
                let Some(s) = fields.text("sensors") else {
                    return;
                };
                if pending.order >= self.inventory_order {
                    self.inventory_order = pending.order;
                    self.sensors = s.to_string();
                    self.camera = Some(s.split(',').any(|item| item == "camera"));
                }
                self.note("SAT", format!("STATUS sensors={s}"), "info");
                // STATUS describes installed parts. A real dropout is already
                // established by consecutive missing readings, even on saturation.
                if let Some(f) = self
                    .faults
                    .iter_mut()
                    .find(|f| Some(f.id) == pending.recovery && f.resolved.is_none())
                {
                    f.steps[0].1 = true;
                }
            }
            "RATE" => {
                if pending.order > self.rate_order
                    && let Some(ms) = fields.num("rate_ms")
                {
                    self.rate_order = pending.order;
                    self.rate_s = (ms / 1000).clamp(1, 60) as u8;
                }
            }
            "SENSE" => {
                self.sense_reply_until = Some(self.t + REPLY_TIMEOUT_S);
            }
            "PHOTO" => {
                if let Ok(id) = self.send(Role::Payload, Uplink::Downlink) {
                    self.photo_command = Some(id);
                    self.photo.state = "downlinking";
                    self.photo_progress_until = Some(self.t + REPLY_TIMEOUT_S);
                } else {
                    self.cancel_photo(
                        "The photo attempt failed. Try again while the link is strong.",
                    );
                }
            }
            "DOWNLINK" => {
                self.photo_progress_until = Some(self.t + REPLY_TIMEOUT_S);
            }
            _ => {}
        }
    }

    fn cancel_photo(&mut self, message: &'static str) {
        self.photo_command = None;
        self.photo_bytes = None;
        self.photo_progress_until = None;
        self.photo_taken_at = None;
        self.photo.state = if self.photo.version == 0 {
            "none"
        } else {
            "done"
        };
        self.photo.attempt_error = Some(message);
    }

    fn photo_done(&mut self) {
        let Some((bytes, crc, buf, received)) = self.photo_bytes.take() else {
            return;
        };
        self.photo_progress_until = None;
        self.photo_command = None;
        if bytes == 0 || received.contains(&false) || proto::crc32(&buf) != crc {
            self.cancel_photo(
                "The photo arrived damaged (CRC failed). Try again while the link is strong.",
            );
            self.note("PAY", "Photo CRC failed.", "bad");
            return;
        }
        let mut reader =
            image::ImageReader::with_format(std::io::Cursor::new(&buf), image::ImageFormat::Jpeg);
        // The serial protocol limits compressed bytes. Limit decoded dimensions as well.
        let mut limits = image::Limits::default();
        limits.max_image_width = Some(2048);
        limits.max_image_height = Some(2048);
        limits.max_alloc = Some(32 * 1024 * 1024);
        reader.limits(limits);
        if reader.decode().is_err() {
            self.cancel_photo("The received photo could not be decoded. Try taking it again.");
            self.note("PAY", "Invalid or oversized JPEG.", "bad");
            return;
        }
        let (over, spin, sunlit) = self.photo_taken_at.unwrap_or((false, 0.0, true));
        let (points, verdict) = if !sunlit {
            (60, "Too dark: the photo was taken in eclipse.")
        } else if spin > 3.0 {
            (
                60,
                "Smeared: the FlatSat was spinning when the shutter opened.",
            )
        } else if !over {
            (150, "Sharp, but the target wasn't under the FlatSat.")
        } else {
            (500, "Sharp, sunlit, on target.")
        };
        self.add("Photo", points - self.photo.points);
        self.photo.points = points;
        self.photo.attempt_error = None;
        self.photo.verdict = verdict.into();
        self.photo.state = "done";
        self.photo_version += 1;
        self.photo.version = self.photo_version;
        self.photo.jpeg = buf;
        self.note(
            "PAY",
            format!("Photo down, CRC good. {verdict}"),
            if points >= 500 { "good" } else { "info" },
        );
    }

    // ---- the clock ----------------------------------------------------------------

    pub fn take_lines(&mut self) -> Vec<String> {
        std::mem::take(&mut self.pending_out)
    }

    /// Advance the game clock. Lines to uplink are left in `take_lines`.
    pub fn tick(&mut self, now_ms: u64) {
        let dt = if self.last_ms == 0 {
            0.0
        } else {
            (now_ms.saturating_sub(self.last_ms) as f64 / 1000.0).min(0.5)
        };
        self.last_ms = now_ms;
        if self.phase != Phase::Countdown && self.phase != Phase::Pass {
            return;
        }
        self.t += dt;
        if self.phase == Phase::Countdown && self.t >= COUNTDOWN_S {
            self.phase = Phase::Pass;
            self.note("GS", "AOS. The FlatSat is above the horizon.", "good");
        }
        self.power(dt);
        self.attitude(dt);
        if self.phase != Phase::Pass {
            return;
        }
        self.schedule();
        self.check_faults();
        // The ground commands the stored-data dump once the link has held for a moment,
        // and asks again if the FlatSat didn't hear it.
        let t = self.t;
        if self.link_up() {
            let since = *self.link_since.get_or_insert(t);
            if !self.aos_done && t - since >= 0.8 && self.aos_sent.is_none_or(|a| t - a > 3.0) {
                self.aos_sent = Some(t);
                self.pending_out.push("AOS".into());
                self.note(
                    "GS",
                    "Link holding. Sent AOS: dump the stored readings.",
                    "cmd",
                );
            }
        } else {
            self.link_since = None;
        }
        // replies that never came
        let t = self.t;
        while let Some(p) = self.pending.front() {
            if t - p.sent < REPLY_TIMEOUT_S {
                break;
            }
            let p = self.pending.pop_front().expect("front exists");
            self.note(
                role_short(p.role),
                format!("No reply to {}. Check the link.", p.command.word()),
                "bad",
            );
            if p.command == Uplink::Photo || p.command == Uplink::Downlink {
                self.cancel_photo("The photo attempt failed. Try again while the link is strong.");
            }
        }
        if self.photo_progress_until.is_some_and(|until| t >= until) {
            let message = "Photo transfer timed out. Try again while the link is strong.";
            self.cancel_photo(message);
            self.note("PAY", message, "bad");
        }
        if self.sense_reply_until.is_some_and(|until| t >= until) {
            self.sense_reply_until = None;
        }
        if let Some(go) = &self.go
            && t - go.asked > 10.0
        {
            self.go = None;
            self.note("FD", "The photo request timed out.", "bad");
        }
        if self.soc <= 0.0 {
            self.soc = 0.0;
            self.finish(Some("Brownout. The battery hit empty, the FlatSat reset and went quiet for the rest of the pass.".into()));
        } else if self.progress() >= 1.0 {
            self.finish(None);
        }
    }

    fn power(&mut self, dt: f64) {
        let sun = if self.sunlit() {
            0.55 * (1.0 - (self.spin_model / 40.0).min(0.6))
        } else {
            0.0
        };
        let base = if self.mode_safe { 0.08 } else { 0.18 };
        let rate = match self.rate_s {
            1 => 0.12,
            5 => 0.04,
            _ => 0.02,
        };
        let heater = if self.heater_stuck { 1.25 } else { 0.0 };
        let detumble = if self.detumble { 0.25 } else { 0.0 };
        self.soc = (self.soc + (sun - base - rate - heater - detumble) * dt).min(100.0);
        // On the bench the real rail never sags, so the station protects the modelled
        // battery the way the firmware protects its rail.
        if self.source == Source::Bench
            && !self.mode_safe
            && self.soc < Self::soc_for_mv(SAFE_BELOW_MV)
            && self.phase == Phase::Pass
        {
            let waiting = self.pending.iter().any(|p| p.command == Uplink::Safe);
            if !waiting && self.send(Role::Power, Uplink::Safe).is_ok() {
                self.note("GS", "Battery model under 28%: station sent SAFE.", "bad");
            }
        }
    }

    fn attitude(&mut self, dt: f64) {
        if self.detumble {
            self.spin_model = 0.3 + (self.spin_model - 0.3) * (-dt / 5.0).exp();
        }
        if self.source == Source::Sim {
            // with no live reading yet, the model is the best guess
            if self.last_live.is_none_or(|t| self.t - t > 3.0) {
                self.spin_dps = self.spin_model;
            }
        }
        if self.source == Source::Bench
            && self
                .faults
                .iter()
                .any(|f| f.kind == Kind::Tumble && f.injected && f.resolved.is_none())
        {
            self.spin_dps = if self
                .last_gyro
                .is_some_and(|last| self.t - last <= f64::from(self.rate_s) + 0.5)
            {
                self.measured_spin.max(self.spin_model)
            } else {
                self.spin_model
            };
        }
        let t = self.t;
        if self.source == Source::Bench
            && !self
                .faults
                .iter()
                .any(|f| f.kind == Kind::Tumble && f.injected && f.resolved.is_none())
        {
            return;
        }
        if self.spin_dps < 3.0 {
            self.still_since.get_or_insert(t);
        } else {
            self.still_since = None;
        }
    }

    fn schedule(&mut self) {
        // If the second missing reading and the script land on the same
        // tick, let the real sensor recover without imposing a power cycle.
        if self.source == Source::Bench
            && self.absent.get("light_lux").copied().unwrap_or(0) >= 2
            && !self
                .faults
                .iter()
                .any(|f| f.kind == Kind::Dropout && f.resolved.is_none())
        {
            self.raise_real(Kind::Dropout);
        }
        let pass_t = self.t - COUNTDOWN_S;
        let faults = self.lvl().faults;
        while self.next_fault < faults.len() && faults[self.next_fault].0 <= pass_t {
            let kind = faults[self.next_fault].1;
            self.next_fault += 1;
            if !self
                .faults
                .iter()
                .any(|f| f.kind == kind && f.resolved.is_none())
            {
                self.raise(kind);
            }
        }
        // the battery can go low without a script
        if self.soc < 22.0
            && !self
                .faults
                .iter()
                .any(|f| f.kind == Kind::LowPower && f.resolved.is_none())
        {
            self.raise(Kind::LowPower);
        }
    }

    fn raise_real(&mut self, kind: Kind) {
        self.raise_fault(kind, true);
    }

    fn raise(&mut self, kind: Kind) {
        self.raise_fault(kind, false);
    }

    fn raise_fault(&mut self, kind: Kind, real: bool) {
        self.fault_ids += 1;
        let t = self.t;
        let bench = self.source == Source::Bench;
        let (symptom, steps, injected): (String, Vec<&str>, bool) = match kind {
            Kind::LowPower => {
                let stuck = self.lvl().faults.iter().any(|(_, k)| *k == Kind::LowPower)
                    && self.soc > 22.0
                    && !self.mode_safe;
                self.heater_stuck = stuck;
                (
                    if stuck {
                        "Battery current jumped: the battery is falling even in sunlight.".into()
                    } else {
                        format!("Battery at {:.0}% and falling.", self.soc)
                    },
                    vec![
                        "Send SAFE to shed every load you can",
                        "Wait for the battery to climb past 30%",
                        "Send NOMINAL",
                    ],
                    false,
                )
            }
            Kind::Dropout => (
                "Light readings have stopped arriving in telemetry.".into(),
                if real {
                    vec![
                        "Send STATUS to check which sensors are installed",
                        "Flag the readings since the dropout",
                        "If the light is too bright, shade the sensor. Check the cable and wait for a good reading.",
                    ]
                } else if bench {
                    vec![
                        "Send STATUS and find the missing sensor",
                        "Flag the readings since the dropout",
                        "Reseat the cable, or ask Power to cycle SAFE then NOMINAL; wait for a good reading",
                    ]
                } else {
                    vec![
                        "Send STATUS and find the missing sensor",
                        "Flag the readings since the dropout",
                        "Ask Power to cycle SAFE then NOMINAL, then wait for a good reading",
                    ]
                },
                true,
            ),
            Kind::Tumble => {
                self.still_since = None;
                if !bench || self.spin_dps <= 20.0 {
                    self.spin_model = 28.0;
                    self.spin_dps = self.spin_model;
                }
                (
                    "Gyro shows the FlatSat spinning faster than 20°/s.".into(),
                    if bench {
                        vec![
                            "Turn on detumble",
                            "Hold the FlatSat still and flat until the gyro reads under 3°/s for 3 s",
                            "Turn detumble off",
                        ]
                    } else {
                        vec![
                            "Turn on detumble",
                            "Wait until the gyro reads under 3°/s for 3 s",
                            "Turn detumble off to save power",
                        ]
                    },
                    bench,
                )
            }
            Kind::LostLink => {
                self.tune_khz = self.doppler_khz();
                self.lock_lost_offset = Some(if self.random() > 0.5 { 6.0 } else { -6.0 });
                (
                    "No frames for 2 seconds. The receiver says it lost lock.".into(),
                    vec![
                        "Tune the receiver back onto the carrier",
                        "Send PING until the FlatSat answers",
                    ],
                    false,
                )
            }
        };
        if bench && !real {
            match kind {
                Kind::Tumble if self.spin_dps <= 20.0 => self
                    .prompts
                    .push("Chaos: give the FlatSat a spin now.".into()),
                Kind::Dropout => self.prompts.push(
                    "Chaos: unplug the light sensor cable (or the station hides its readings)."
                        .into(),
                ),
                _ => {}
            }
        }
        let id = self.fault_ids;
        self.faults.push(Fault {
            id,
            kind,
            symptom: symptom.clone(),
            started: t,
            assigned: None,
            assigned_at: None,
            resolved: None,
            steps: steps.into_iter().map(|s| (s.to_string(), false)).collect(),
            injected: injected && !real,
            points: 0,
            marker: t,
        });
        self.note("ALARM", symptom, "alarm");
    }

    /// Recheck at the actual switch-off, including samples received since the last tick.
    fn update_tumble_steps(&mut self, switching_off: bool) {
        let Some(f) = self
            .faults
            .iter_mut()
            .find(|f| f.kind == Kind::Tumble && f.resolved.is_none())
        else {
            return;
        };
        let confirmed = if f.injected_or_sim(self.source) {
            self.spin_model < 3.0
                && self.spin_dps < 3.0
                && self.still_since.is_some_and(|start| self.t - start >= 3.0)
        } else {
            self.still_since
                .zip(self.last_gyro)
                .is_some_and(|(start, last)| {
                    last - start >= 3.0 - 1e-6 && self.t - last <= f64::from(self.rate_s) + 0.5
                })
        };
        f.steps[0].1 = !switching_off || confirmed;
        f.steps[1].1 = confirmed;
        f.steps[2].1 = switching_off && confirmed;
    }

    fn check_faults(&mut self) {
        if self.detumble {
            self.update_tumble_steps(false);
        }
        let t = self.t;
        let soc = self.soc;
        let safe = self.mode_safe;
        let tuned = self.tuned();
        let light_back =
            self.fields.has("light_lux") && self.last_live.is_some_and(|l| l > t - 1.5);
        let source = self.source;
        let mut resolved = vec![];
        for f in self.faults.iter_mut().filter(|f| f.resolved.is_none()) {
            match f.kind {
                Kind::LowPower => {
                    if safe {
                        f.steps[0].1 = true;
                    }
                    if f.steps[0].1 && soc >= 30.0 {
                        f.steps[1].1 = true;
                    }
                    if f.steps[1].1 && !safe {
                        f.steps[2].1 = true;
                    }
                }
                Kind::Tumble => {} // Updated while active and at switch-off.
                Kind::LostLink => {
                    f.steps[0].1 = tuned;
                    if !tuned {
                        f.steps[1].1 = false;
                    }
                }
                Kind::Dropout => {
                    let cleared = if f.injected_or_sim(source) {
                        f.marker < 0.0
                    } else {
                        true
                    };
                    if f.steps[0].1 && f.steps[1].1 && cleared && light_back && f.assigned.is_some()
                    {
                        f.steps[2].1 = true;
                    }
                }
            }
            if f.assigned.is_some() && f.steps.iter().all(|(_, done)| *done) {
                f.resolved = Some(t);
                let took = t - f.started;
                f.points = (600.0 - 8.0 * took).clamp(100.0, 600.0) as i64;
                resolved.push((f.kind, f.points, took));
            }
        }
        for (kind, points, took) in resolved {
            self.add("Faults recovered", points);
            if kind == Kind::LostLink {
                self.lock_lost_offset = None;
            }
            self.note(
                role_short(kind.owner()),
                format!("Recovered in {took:.0} s: +{points}"),
                "good",
            );
        }
    }

    fn finish(&mut self, lost: Option<String>) {
        self.phase = Phase::Debrief;
        let open = self.faults.iter().filter(|f| f.resolved.is_none()).count();
        let science = self.science.iter().all(|s| s.done)
            && (self.photo.points >= 500 || self.camera == Some(false));
        if lost.is_none() && open == 0 && self.soc >= 40.0 {
            self.add("Battery left at LOS", 200);
        }
        self.stars = if lost.is_some() || open > 0 {
            0
        } else if !science {
            1
        } else if self.score < self.lvl().three_star {
            2
        } else {
            3
        };
        if let Some(why) = &lost {
            self.note("FD", why.clone(), "alarm");
        } else {
            self.note("GS", "LOS. The FlatSat has set.", "info");
        }
        self.best[self.level] = self.best[self.level].max(self.stars);
        self.lost = lost;
        self.go = None;
        self.detumble = false;
    }
}

trait FaultExt {
    fn injected_or_sim(&self, source: Source) -> bool;
}

impl FaultExt for Fault {
    /// The station drives this fault itself (always in the simulation; on the bench only
    /// when the crew could not make it happen for real).
    fn injected_or_sim(&self, source: Source) -> bool {
        source == Source::Sim || self.injected
    }
}

fn role_short(role: Role) -> &'static str {
    match role {
        Role::Fd => "FD",
        Role::Comms => "COM",
        Role::Power => "PWR",
        Role::Payload => "PAY",
    }
}

#[cfg(test)]
mod tests {
    use super::super::sim::SimCraft;
    use super::*;

    /// Run the engine against the simulated FlatSat with a perfect link, like the station
    /// does but without relays. `crew` acts each tick.
    fn fly(level: usize, mut crew: impl FnMut(&mut Engine, &mut Vec<String>)) -> Engine {
        let mut e = Engine::new(Source::Sim, 7);
        let mut craft = SimCraft::new(0);
        e.tick(1);
        e.act(Role::Fd, "start", Some(level as f64), None).unwrap();
        let mut visible = false;
        let mut said = vec![];
        for step in 1..2000u64 {
            let now = step * 100;
            e.tick(now);
            // the comms crew points perfectly unless the test moves the antenna itself
            if e.visible() != visible {
                visible = e.visible();
                if !visible {
                    craft.command("LOS", now);
                }
            }
            crew(&mut e, &mut said);
            for line in e.take_lines() {
                if e.link_up() {
                    for reply in craft.command(&line, now) {
                        e.on_line(&reply);
                    }
                }
            }
            for line in craft.tick(now, &e.world()) {
                if e.link_up() {
                    e.on_line(&line);
                }
            }
            if e.phase == Phase::Debrief {
                break;
            }
        }
        e
    }

    #[test]
    fn reset_releases_command_cooldown_and_refused_sense_earns_no_credit() {
        let mut e = Engine::new(Source::Sim, 7);
        e.t = 67.0;
        e.cooldown(Role::Payload).unwrap();
        e.reset(0);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        point(&mut e);
        e.act(Role::Payload, "sense", None, None).unwrap();
        let id = e.pending.back().unwrap().id;
        e.on_line(&format!("NAK {id} SENSE duplicate"));
        e.on_line("CSC1 seq=117 t_ms=12000 mode=NOMINAL temp_mc=24002 volt_mv=3314");
        assert!(!e.science[0].done);
    }

    #[test]
    fn partial_photo_expires_even_after_the_command_is_acknowledged() {
        let mut e = Engine::new(Source::Sim, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        e.last_ms = 1;
        point(&mut e);
        e.act(Role::Payload, "photo", None, None).unwrap();
        e.act(Role::Fd, "go", e.go.as_ref().map(|r| f64::from(r.id)), None)
            .unwrap();
        let id = e.pending.back().unwrap().id;
        e.on_line(&format!("ACK {id} PHOTO"));
        let id = e.pending.back().unwrap().id;
        e.on_line(&format!("ACK {id} DOWNLINK"));
        e.on_line("IMG BEGIN id=9 n=1 bytes=900 crc32=1A2B");
        e.on_line("IMG 0 FFD8");
        for tick in 1..=50 {
            e.tick(1 + 100 * tick);
        }
        assert!(e.photo_bytes.is_none());
        assert!(e.act(Role::Payload, "photo", None, None).is_ok());
    }

    #[test]
    fn photo_can_finish_without_a_downlink_ack_and_versions_survive_reset() {
        let mut e = Engine::new(Source::Bench, 7);
        let jpeg = super::super::sim::picture(&World::default(), 1).unwrap();
        for version in 1..=2 {
            e.reset(0);
            e.phase = Phase::Pass;
            e.t = COUNTDOWN_S;
            e.last_ms = 1;
            point(&mut e);
            e.act(Role::Payload, "photo", None, None).unwrap();
            e.act(Role::Fd, "go", e.go.as_ref().map(|r| f64::from(r.id)), None)
                .unwrap();
            let photo = e.pending.back().unwrap().id;
            e.on_line(&format!("ACK {photo} PHOTO"));
            let id = e.pending.back().unwrap().id;
            e.on_line(&format!("IMG BEGIN id={photo} bytes=4 crc32=ABCD"));
            assert!(e.photo_bytes.is_none());
            e.on_line(&format!(
                "IMG BEGIN id={id} bytes={} crc32={:X}",
                jpeg.len(),
                proto::crc32(&jpeg)
            ));
            for (i, chunk) in jpeg.chunks(48).enumerate() {
                let hex: String = chunk.iter().map(|b| format!("{b:02X}")).collect();
                e.on_line(&format!("IMG {} {hex}", i * 48));
            }
            e.on_line("IMG END");
            e.on_line(&format!("ACK {id} DOWNLINK"));
            for tick in 1..=50 {
                e.tick(1 + 100 * tick);
            }
            assert_eq!(e.photo.state, "done");
            assert_eq!(e.photo.version, version);
            assert_eq!(e.photo.jpeg, jpeg);
        }
    }

    #[test]
    fn failed_retakes_preserve_the_completed_photo_and_score() {
        let mut e = Engine::new(Source::Bench, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        e.last_ms = 1;
        point(&mut e);
        let jpeg = super::super::sim::picture(&World::default(), 1).unwrap();
        e.photo_taken_at = Some((true, 0.0, true));
        e.photo_bytes = Some((
            jpeg.len(),
            proto::crc32(&jpeg),
            jpeg.clone(),
            vec![true; jpeg.len()],
        ));
        e.photo_done();

        for failure in ["rejected", "timeout", "corrupt", "invalid JPEG"] {
            point(&mut e);
            e.act(Role::Payload, "photo", None, None).unwrap();
            e.act(Role::Fd, "go", e.go.as_ref().map(|r| f64::from(r.id)), None)
                .unwrap();
            assert!(e.photo.attempt_error.is_none());
            let id = e.pending.back().unwrap().id;
            match failure {
                "rejected" => e.on_line(&format!("NAK {id} PHOTO busy")),
                "timeout" => {
                    let start = e.last_ms;
                    for tick in 1..=50 {
                        e.tick(start + 100 * tick);
                    }
                }
                _ => {
                    e.on_line(&format!("ACK {id} PHOTO"));
                    let downlink_id = e.photo_command.unwrap();
                    let crc = if failure == "invalid JPEG" {
                        proto::crc32(&[0xff, 0xd8])
                    } else {
                        0
                    };
                    e.on_line(&format!(
                        "IMG BEGIN id={downlink_id} bytes=2 crc32={crc:08X}"
                    ));
                    e.on_line("IMG 0 FFD8");
                    e.on_line("IMG END");
                }
            }
            assert_eq!(e.photo.state, "done", "{failure}");
            assert!(e.photo.attempt_error.is_some());
            assert_eq!(e.photo.version, 1);
            assert_eq!(e.photo.jpeg, jpeg);
            assert_eq!(e.photo.verdict, "Sharp, sunlit, on target.");
            assert_eq!(e.photo.points, 500);
            assert_eq!(e.breakdown["Photo"], 500);
        }

        e.photo_taken_at = Some((false, 0.0, true));
        e.photo_bytes = Some((
            jpeg.len(),
            proto::crc32(&jpeg),
            jpeg.clone(),
            vec![true; jpeg.len()],
        ));
        e.photo_done();
        assert_eq!(e.photo.version, 2);
        assert!(e.photo.attempt_error.is_none());
        assert_eq!(e.breakdown["Photo"], 150);
    }

    #[test]
    fn real_dropout_recovers_with_an_installed_sensor() {
        let mut e = Engine::new(Source::Bench, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        point(&mut e);
        for seq in 1..=5 {
            let field = if seq <= 3 {
                "light_lux=350"
            } else {
                "light_saturated=1"
            };
            e.on_line(&format!("CSC1 seq={seq} {field}"));
        }
        e.schedule();
        let fault = e.faults[0].id;
        e.act(Role::Fd, "assign", Some(3.0), Some(fault)).unwrap();
        let id = e.send(Role::Payload, Uplink::Status).unwrap();
        e.on_line(&format!("ACK {id} STATUS parts=tsl2561"));
        e.act(Role::Payload, "flag", None, None).unwrap();
        e.check_faults();
        assert!(e.faults[0].resolved.is_none());
        e.on_line("CSC1 seq=6 light_lux=300");
        e.check_faults();
        assert!(e.faults[0].resolved.is_some());
    }

    #[test]
    fn overlapping_dropout_and_board_cadence() {
        let mut e = Engine::new(Source::Bench, 7);
        e.reset(1);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S + 14.0;
        point(&mut e);
        for seq in 1..=5 {
            let field = if seq <= 3 {
                "light_lux=350"
            } else {
                "light_saturated=1"
            };
            e.on_line(&format!("CSC1 seq={seq} {field}"));
        }
        e.schedule();
        assert_eq!(e.faults.len(), 1);
        assert!(!e.faults[0].injected);
        let id = e.send(Role::Payload, Uplink::Status).unwrap();
        e.on_line(&format!(
            "ACK {id} STATUS mode=NOMINAL rate_ms=5000 parts=tsl2561"
        ));
        assert_eq!(e.rate_s, 5);
        e.raise(Kind::Tumble);
        e.detumble = true;
        for _ in 0..250 {
            e.attitude(0.1);
        }
        assert!(e.spin_dps < 3.0);
    }

    #[test]
    fn measured_spin_overrides_a_scripted_tumble_until_real_quiet_samples_arrive() {
        for script_first in [false, true] {
            let mut e = Engine::new(Source::Bench, 7);
            e.reset(1);
            e.phase = Phase::Pass;
            e.t = COUNTDOWN_S + 48.0;
            point(&mut e);
            if script_first {
                e.schedule();
            }
            e.on_line("CSC1 seq=1 gx_mdps=34000");
            e.schedule();
            let mut tumbles = e.faults.iter().filter(|f| f.kind == Kind::Tumble);
            let fault = tumbles.next().unwrap();
            assert!(!fault.injected);
            let id = fault.id;
            assert!(tumbles.next().is_none());
            e.act(Role::Fd, "assign", Some(2.0), Some(id)).unwrap();
            e.act(Role::Power, "detumble", None, None).unwrap();
            for seq in 2..=20 {
                e.t += 1.0;
                point(&mut e);
                e.on_line(&format!("CSC1 seq={seq} temp_mc=20000"));
                e.attitude(1.0);
                e.check_faults();
            }
            let fault = e.faults.iter().find(|f| f.id == id).unwrap();
            assert!(!fault.steps[1].1);
            assert_eq!(e.spin_dps, 34.0);
            for seq in 21..=24 {
                e.t += 1.0;
                point(&mut e);
                e.on_line(&format!("CSC1 seq={seq} gx_mdps=0"));
                e.check_faults();
            }
            e.act(Role::Power, "detumble", None, None).unwrap();
            e.check_faults();
            assert!(
                e.faults
                    .iter()
                    .find(|f| f.id == id)
                    .unwrap()
                    .resolved
                    .is_some()
            );
        }
    }

    #[test]
    fn real_detumble_requires_fresh_gyro_samples() {
        let mut e = Engine::new(Source::Bench, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        point(&mut e);
        e.on_line("CSC1 seq=1 gx_mdps=30000");
        e.schedule();
        e.detumble = true;
        e.on_line("CSC1 seq=2 gx_mdps=0");
        e.t += 4.0;
        e.on_line("CSC1 seq=3 temp_mc=10000");
        e.check_faults();
        assert!(!e.faults[0].steps[1].1);
        for seq in 4..=7 {
            e.t += 1.0;
            point(&mut e);
            e.on_line(&format!("CSC1 seq={seq} gx_mdps=0"));
            e.check_faults();
            assert_eq!(e.faults[0].steps[1].1, seq == 7);
        }
    }

    #[test]
    fn renewed_motion_or_a_gyro_gap_cancels_a_qualified_detumble() {
        for motion in [true, false] {
            let mut e = Engine::new(Source::Bench, 7);
            e.phase = Phase::Pass;
            e.t = COUNTDOWN_S;
            point(&mut e);
            e.on_line("CSC1 seq=1 gx_mdps=30000");
            e.schedule();
            e.act(Role::Fd, "assign", Some(2.0), Some(e.faults[0].id))
                .unwrap();
            e.act(Role::Power, "detumble", None, None).unwrap();
            for seq in 2..=5 {
                e.t += 1.0;
                point(&mut e);
                e.on_line(&format!("CSC1 seq={seq} gx_mdps=0"));
                e.check_faults();
            }
            assert!(e.faults[0].steps[1].1);
            if motion {
                e.on_line("CSC1 seq=6 gx_mdps=12000");
            } else {
                e.t += 2.5;
            }
            // A crew action can arrive between the reading and the next clock tick.
            e.act(Role::Power, "detumble", None, None).unwrap();
            e.check_faults();
            assert!(e.faults[0].steps.iter().all(|(_, done)| !done));
            assert!(e.faults[0].resolved.is_none());
            e.act(Role::Power, "detumble", None, None).unwrap();
            for seq in 7..=10 {
                e.t += 1.0;
                point(&mut e);
                e.on_line(&format!("CSC1 seq={seq} gx_mdps=0"));
                e.check_faults();
            }
            e.act(Role::Power, "detumble", None, None).unwrap();
            e.check_faults();
            assert!(e.faults[0].resolved.is_some());
        }
    }

    #[test]
    fn a_new_tumble_needs_new_stillness() {
        for source in [Source::Bench, Source::Sim] {
            let mut e = Engine::new(source, 7);
            e.phase = Phase::Pass;
            e.t = COUNTDOWN_S;
            e.detumble = true;
            e.still_since = Some(e.t - 5.0);
            e.raise(Kind::Tumble);
            e.check_faults();
            assert!(!e.faults[0].steps[1].1);
            assert!(e.spin_dps > 20.0);
        }
    }

    #[test]
    fn late_replies_cannot_answer_a_new_alarm() {
        let mut e = Engine::new(Source::Bench, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        point(&mut e);
        let old_ping = e.send(Role::Comms, Uplink::Ping).unwrap();
        let old_status = e.send(Role::Payload, Uplink::Status).unwrap();
        e.raise(Kind::LostLink);
        e.raise_real(Kind::Dropout);
        e.act(Role::Fd, "assign", Some(1.0), Some(e.faults[0].id))
            .unwrap();
        e.act(Role::Fd, "assign", Some(3.0), Some(e.faults[1].id))
            .unwrap();
        let untuned_ping = e.send(Role::Comms, Uplink::Ping).unwrap();
        e.tune_khz = e.carrier_khz();
        e.on_line(&format!("ACK {old_ping} PING"));
        e.on_line(&format!("ACK {untuned_ping} PING"));
        e.on_line(&format!("ACK {old_status} STATUS sensors=light"));
        e.check_faults();
        assert!(!e.faults[0].steps[1].1);
        assert!(!e.faults[1].steps[0].1);
        let ping = e.send(Role::Comms, Uplink::Ping).unwrap();
        let status = e.send(Role::Payload, Uplink::Status).unwrap();
        e.on_line(&format!("ACK {ping} PING"));
        e.on_line(&format!("ACK {status} STATUS sensors=light"));
        e.check_faults();
        assert!(e.faults[0].resolved.is_some());
        assert!(e.faults[1].steps[0].1);
    }

    #[test]
    fn status_replies_preserve_newest_fields_in_either_order() {
        for reverse in [false, true] {
            let mut e = Engine::new(Source::Bench, 7);
            e.phase = Phase::Pass;
            e.t = COUNTDOWN_S;
            point(&mut e);
            e.next_id = 999_999;
            let a = e.send(Role::Payload, Uplink::Status).unwrap();
            let b = e.send(Role::Payload, Uplink::Status).unwrap();
            let mut replies = [
                format!("ACK {a} STATUS mode=NOMINAL rate_ms=1000 sensors=light"),
                format!("ACK {b} STATUS mode=SAFE rate_ms=10000 sensors=light,camera"),
            ];
            if reverse {
                replies.reverse();
            }
            for reply in replies {
                e.on_line(&reply);
            }
            assert!(e.mode_safe);
            assert_eq!(e.rate_s, 10);
            assert_eq!(e.camera, Some(true));
        }
    }

    #[test]
    fn late_rate_cannot_undo_safe_or_a_newer_rate() {
        for safe in [true, false] {
            let mut e = Engine::new(Source::Bench, 7);
            e.phase = Phase::Pass;
            e.t = COUNTDOWN_S;
            point(&mut e);
            let a = e.send(Role::Power, Uplink::Rate(5)).unwrap();
            if safe {
                e.on_line("EVT mode=SAFE reason=rail_low");
            } else {
                let b = e.send(Role::Power, Uplink::Rate(10)).unwrap();
                e.on_line(&format!("ACK {b} RATE rate_ms=10000"));
            }
            e.on_line(&format!("ACK {a} RATE rate_ms=5000"));
            assert_eq!(e.rate_s, 10);
        }
    }

    #[test]
    fn delayed_status_keeps_newer_mode_and_updates_inventory() {
        let mut e = Engine::new(Source::Bench, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        point(&mut e);
        let id = e.send(Role::Payload, Uplink::Status).unwrap();
        e.on_line("EVT mode=SAFE reason=rail_low");
        e.on_line(&format!(
            "ACK {id} STATUS mode=NOMINAL rate_ms=1000 sensors=light,camera"
        ));
        assert!(e.mode_safe);
        assert_eq!(e.rate_s, 10);
        assert_eq!(e.camera, Some(true));
    }

    #[test]
    fn status_normalizes_both_boards_and_ignores_unmatched_replies() {
        let mut e = Engine::new(Source::Bench, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        point(&mut e);
        let id = e.send(Role::Payload, Uplink::Status).unwrap();
        e.on_line(&format!("NAK {id} PHOTO camera not found"));
        assert_eq!((e.score, e.camera), (0, None));
        e.on_line(&format!(
            "ACK {id} STATUS parts=oled,rtc,sd,bme280,tsl2561,lsm6ds3,camera,no_divider"
        ));
        assert_eq!(e.camera, Some(true));
        assert!(e.sensors.split(',').any(|s| s == "light"));
        e.on_line(&format!("NAK {id} STATUS duplicate"));
        assert_eq!(e.score, 0);
        let id = e.send(Role::Payload, Uplink::Status).unwrap();
        e.on_line(&format!(
            "ACK {id} STATUS sensors=temp+humidity,pressure,color,imu,rail"
        ));
        assert_eq!(e.camera, Some(false));
        assert!(e.sensors.contains("light"));
        let id = e.send(Role::Payload, Uplink::Status).unwrap();
        e.on_line(&format!("ACK {id} STATUS parts=oled,no_divider"));
        assert!(!e.sensors.contains("light"));
        let id = e.send(Role::Payload, Uplink::Sense).unwrap();
        for _ in 0..2 {
            e.on_line(&format!("NAK {id} SENSE duplicate"));
        }
        assert_eq!(e.score, -25);
    }

    #[test]
    fn bench_reset_forgets_measurements_and_fault_evidence() {
        let mut e = Engine::new(Source::Bench, 7);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        point(&mut e);
        e.on_line("CSC1 seq=1 light_lux=456 gx_mdps=36000");
        e.absent.insert("light_lux", 2);
        e.reset(0);
        e.phase = Phase::Pass;
        e.t = COUNTDOWN_S;
        e.schedule();
        assert!(e.fields.0.is_empty() && e.present.is_empty() && e.absent.is_empty());
        assert_eq!(e.spin_dps, 0.0);
        assert!(e.faults.is_empty());
    }

    fn point(e: &mut Engine) {
        let (az, el) = e.sat_azel();
        e.ant_az = az;
        e.ant_el = el;
    }

    #[test]
    fn idle_crew_loses_the_battery_or_the_stars() {
        let e = fly(0, |e, _| point(e));
        assert_eq!(e.phase, Phase::Debrief);
        assert_eq!(e.stars, 0, "an unanswered alarm means no stars");
        assert!(e.faults.iter().all(|f| f.resolved.is_none()));
    }

    /// A quick, careful crew: what three stars looks like.
    fn good_crew(e: &mut Engine, _: &mut Vec<String>) {
        point(e);
        let gap = e.carrier_khz() - e.tune_khz;
        if (!e.tuned() || gap.abs() > 0.6) && e.lock_lost_offset.is_some() {
            let _ = e.act(Role::Comms, "tune", Some(gap.clamp(-2.0, 2.0)), None);
        }
        if let Some(f) = e
            .faults
            .iter()
            .find(|f| f.resolved.is_none() && f.assigned.is_none())
            .cloned()
        {
            let slot = match f.kind.owner() {
                Role::Comms => 1.0,
                Role::Power => 2.0,
                _ => 3.0,
            };
            e.act(Role::Fd, "assign", Some(slot), Some(f.id)).unwrap();
        }
        for f in e.faults.clone().iter().filter(|f| f.resolved.is_none()) {
            match f.kind {
                Kind::LowPower => {
                    if !e.mode_safe && !f.steps[0].1 {
                        let _ = e.act(Role::Power, "safe", None, None);
                    } else if f.steps[1].1 && e.mode_safe {
                        let _ = e.act(Role::Power, "nominal", None, None);
                    }
                }
                Kind::Tumble => {
                    // Detumble toggles: on for step 1, off again once step 2 is done.
                    if (!f.steps[0].1 && !e.detumble) || (f.steps[1].1 && e.detumble) {
                        let _ = e.act(Role::Power, "detumble", None, None);
                    }
                }
                Kind::LostLink => {
                    if f.steps[0].1 && e.tuned() && (e.t * 10.0) as i64 % 12 == 0 {
                        let _ = e.act(Role::Comms, "ping", None, None);
                    }
                }
                Kind::Dropout => {
                    if !f.steps[0].1 {
                        let _ = e.act(Role::Payload, "status", None, None);
                    } else if !f.steps[1].1 {
                        let _ = e.act(Role::Payload, "flag", None, None);
                    } else if !e.mode_safe && f.marker >= 0.0 {
                        let _ = e.act(Role::Power, "safe", None, None);
                    } else if e.mode_safe && e.soc >= 30.0 {
                        let _ = e.act(Role::Power, "nominal", None, None);
                    }
                }
            }
        }
        let sunlit = e.sunlit();
        let wanted = e.science.iter().any(|s| {
            !s.done
                && match s.when {
                    When::Sun => sunlit,
                    When::Eclipse => !sunlit,
                    When::Any => true,
                }
        });
        if wanted
            && e.sense_reply_until.is_none()
            && !e.pending.iter().any(|p| p.command == Uplink::Sense)
            && e.progress() > 0.05
        {
            let _ = e.act(Role::Payload, "sense", None, None);
        }
        if e.over_target()
            && e.sunlit()
            && e.spin_dps < 3.0
            && e.photo.state == "none"
            && e.go.is_none()
        {
            let _ = e.act(Role::Payload, "photo", None, None);
        }
        if e.go.is_some() {
            let _ = e.act(Role::Fd, "go", e.go.as_ref().map(|r| f64::from(r.id)), None);
        }
    }

    #[test]
    fn safe_sheds_a_heater_that_stuck_while_already_safe() {
        let mut e = Engine::new(Source::Sim, 1);
        e.mode_safe = true;
        e.heater_stuck = true;
        e.set_mode(true, "");
        assert!(!e.heater_stuck);
    }

    #[test]
    fn good_crew_earns_three_stars_on_every_level() {
        for (level, spec) in LEVELS.iter().enumerate() {
            let e = fly(level, good_crew);
            println!("level {} score {} {:?}", level + 1, e.score, e.breakdown);
            assert!(e.lost.is_none(), "level {level}: {:?}", e.lost);
            assert!(
                e.faults.iter().all(|f| f.resolved.is_some()),
                "level {level}: {:?}",
                e.faults
            );
            assert!(
                e.science.iter().all(|s| s.done),
                "level {level}: {:?}",
                e.science
            );
            assert_eq!(e.photo.points, 500, "level {level}: {}", e.photo.verdict);
            assert!(
                e.stored_recovered > 0,
                "the stored readings came down at AOS"
            );
            assert!(
                e.score >= spec.three_star,
                "level {level} score {} {:?}",
                e.score,
                e.breakdown
            );
            assert_eq!(e.stars, 3);
        }
    }

    #[test]
    fn wrong_assignment_costs_points_and_keeps_the_alarm() {
        let mut e = Engine::new(Source::Sim, 1);
        e.tick(1);
        e.act(Role::Fd, "start", Some(0.0), None).unwrap();
        for s in 1..=230 {
            e.tick(1 + s * 100);
        }
        assert_eq!(e.faults.len(), 1);
        let id = e.faults[0].id;
        assert!(e.act(Role::Fd, "assign", Some(1.0), Some(id)).is_err());
        assert_eq!(e.score, -100);
        assert!(e.faults[0].assigned.is_none());
        assert!(e.act(Role::Fd, "assign", Some(2.0), Some(id)).is_ok());
    }

    #[test]
    fn bench_sense_scores_the_current_light_reading() {
        for (prior, current, expected) in [(900, 0, 1), (0, 900, 0), (0, LIGHT_SUN_LUX, 0)] {
            let mut e = Engine::new(Source::Bench, 7);
            e.reset(1);
            e.phase = Phase::Pass;
            e.t = COUNTDOWN_S;
            point(&mut e);
            e.on_line(&format!("CSC1 seq=1 t_ms=1000 light_lux={prior}"));
            e.act(Role::Payload, "sense", None, None).unwrap();
            let id = e.pending.back().unwrap().id;
            e.on_line(&format!("ACK {id} SENSE"));
            e.on_line(&format!("CSC1 seq=2 t_ms=2000 light_lux={current}"));
            assert!(e.science[expected].done);
            assert!(!e.science[1 - expected].done);
        }
    }

    #[test]
    fn assignment_targets_the_selected_alarm_and_stops_at_debrief() {
        let mut e = Engine::new(Source::Sim, 7);
        e.reset(1);
        e.phase = Phase::Pass;
        e.raise(Kind::Dropout);
        e.raise(Kind::Tumble);
        let (first, second) = (e.faults[0].id, e.faults[1].id);

        assert!(e.act(Role::Fd, "assign", Some(2.0), None).is_err());
        assert_eq!(e.score, 0);
        e.act(Role::Fd, "assign", Some(2.0), Some(second)).unwrap();
        assert_eq!(e.faults[1].assigned, Some(Role::Power));
        assert!(e.faults[0].assigned.is_none());
        let score = e.score;
        assert!(e.act(Role::Fd, "assign", Some(2.0), Some(second)).is_err());
        assert_eq!(e.score, score);

        e.act(Role::Fd, "abort", None, None).unwrap();
        assert_eq!(e.phase, Phase::Debrief);
        let (score, notes) = (e.score, e.log.len());
        for role in [1.0, 3.0] {
            assert!(e.act(Role::Fd, "assign", Some(role), Some(first)).is_err());
        }
        assert_eq!((e.score, e.log.len()), (score, notes));
        assert!(e.faults[0].assigned.is_none());
    }

    #[test]
    fn stale_decision_cannot_consume_a_new_photo_request() {
        let mut e = Engine::new(Source::Sim, 7);
        e.phase = Phase::Pass;
        e.act(Role::Payload, "photo", None, None).unwrap();
        let old = Some(f64::from(e.go.as_ref().unwrap().id));
        e.act(Role::Fd, "nogo", old, None).unwrap();
        e.act(Role::Payload, "photo", None, None).unwrap();
        let battery = e.soc;
        for action in ["go", "nogo"] {
            assert!(e.act(Role::Fd, action, old, None).is_err());
            assert!(e.go.is_some());
            assert_eq!(e.soc, battery);
        }
    }

    #[test]
    fn invalid_light_cannot_complete_science() {
        for reading in ["NA", "-1", "200001"] {
            let mut e = Engine::new(Source::Bench, 7);
            e.reset(1);
            e.phase = Phase::Pass;
            point(&mut e);
            e.sense_reply_until = Some(e.t + 1.0);
            e.on_line(&format!("CSC1 seq=2 light_lux={reading}"));
            assert!(!e.fields.has("light_lux"));
            assert!(e.science.iter().all(|s| !s.done));
            assert!(!e.breakdown.contains_key("Science readings"));
        }
    }

    #[test]
    fn mispointing_cuts_the_link() {
        let mut e = Engine::new(Source::Sim, 1);
        e.tick(1);
        e.act(Role::Fd, "start", Some(2.0), None).unwrap();
        for s in 1..=120 {
            e.tick(1 + s * 100);
        }
        point(&mut e);
        assert!(e.link_up());
        e.ant_az = wrap(e.ant_az + 90.0);
        assert!(!e.link_up());
        assert_eq!(e.signal(), 0.0);
    }

    #[test]
    fn lost_lock_needs_tuning_then_a_ping() {
        let mut said = 0;
        let e = fly(2, |e, _| {
            point(e);
            let Some(f) = e
                .faults
                .iter()
                .find(|f| f.resolved.is_none() && f.kind == Kind::LostLink)
                .cloned()
            else {
                // keep the others out of the way: clear power and tumble faults
                for f in e.faults.clone().iter().filter(|f| f.resolved.is_none()) {
                    if f.assigned.is_none() {
                        let _ = e.act(Role::Fd, "assign", Some(2.0), Some(f.id));
                    }
                    if f.kind == Kind::LowPower && !e.mode_safe && !f.steps[0].1 {
                        let _ = e.act(Role::Power, "safe", None, None);
                    }
                }
                return;
            };
            if f.assigned.is_none() {
                e.act(Role::Fd, "assign", Some(1.0), Some(f.id)).unwrap();
            }
            assert!(!e.link_up() || e.tuned());
            let gap = e.carrier_khz() - e.tune_khz;
            if gap.abs() > 0.5 {
                let _ = e.act(Role::Comms, "tune", Some(gap.clamp(-2.0, 2.0)), None);
            } else if e.t - said as f64 > 1.0 {
                said = e.t as u64;
                let _ = e.act(Role::Comms, "ping", None, None);
            }
        });
        let lost = e.faults.iter().find(|f| f.kind == Kind::LostLink).unwrap();
        assert!(lost.resolved.is_some(), "{lost:?}");
    }

    #[test]
    fn separation_is_symmetric_and_bounded() {
        assert!((separation(10.0, 0.0, 350.0, 0.0) - 20.0).abs() < 1e-6);
        assert!((separation(0.0, 90.0, 180.0, 90.0)).abs() < 1e-6);
        assert!((separation(0.0, 0.0, 180.0, 0.0) - 180.0).abs() < 1e-6);
    }

    #[test]
    fn bench_nominal_is_held_back_on_a_low_model_battery() {
        let mut e = Engine::new(Source::Bench, 3);
        e.tick(1);
        e.act(Role::Fd, "start", Some(0.0), None).unwrap();
        for s in 1..=100 {
            e.tick(1 + s * 100);
        }
        e.soc = 20.0;
        assert!(e.act(Role::Power, "nominal", None, None).is_err());
        assert!(e.take_lines().iter().all(|l| !l.contains("NOMINAL")));
    }
}
