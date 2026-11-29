//! Mission Control: a crew game for the classroom FlatSat.
//!
//! Four players (flight director, comms, power and attitude, payload) fly one pass at a
//! time over the classroom ground station. The FlatSat is the bench CubeSat on a USB
//! serial port (`--device`), or the simulated FlatSat when no board is plugged in.
//!
//! Every command and every line of telemetry crosses Media over QUIC, the same way the
//! two-relay classroom station works: the ground console publishes `mission/uplink` on the
//! ground relay, the FlatSat publishes `mission/downlink` on its own relay, and a bridge
//! joins them only while the link is up. Point the antenna away, or lose receiver lock,
//! and the bridge really drops: commands go nowhere and telemetry stops.
//!
//! Safety: both relays listen on 127.0.0.1 only. The web console listens on 127.0.0.1
//! unless `--lan` is given, and then it answers only private network addresses, checks
//! the Host header, and needs the crew code printed at start. Only a fixed list of
//! bounded commands can reach the board.

pub mod engine;
pub mod proto;
pub mod sim;
mod web;

use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use anyhow::{Context, Result};
use moq_net::{Pattern, Patterns, Timestamp, origin, track};
use tokio::sync::{mpsc, watch};

use super::{Link, connect, moq_net, start_relay, unix_ms};
use engine::{Engine, Source};
use sim::{SimCraft, World};

const UPLINK: &str = "mission/uplink";
const DOWNLINK: &str = "mission/downlink";
const TRACK: &str = "lines.v1";
const TICK: Duration = Duration::from_millis(100);
/// Commands the FlatSat side accepts per second, whatever the console sends.
const CRAFT_COMMANDS_PER_S: u32 = 4;

#[derive(clap::Args)]
pub(crate) struct MissionArgs {
    /// Local HTTP port for the crew consoles.
    #[arg(long, default_value_t = 8090)]
    port: u16,
    /// Serial device of a bench CubeSat running firmware/arduino-cubesat or
    /// firmware/xiao-cubesat. Set its speed first: `stty -F /dev/ttyACM0 115200 raw -echo`.
    /// Without it, the simulated FlatSat flies.
    #[arg(long)]
    device: Option<PathBuf>,
    /// Let phones and laptops on the classroom network join. Only private addresses are
    /// answered, and every screen needs the crew code printed at start.
    #[arg(long)]
    lan: bool,
}

pub(crate) struct Shared {
    pub engine: Mutex<Engine>,
    pub crew_code: String,
    pub lan: bool,
    pub port: u16,
    pub device: Option<String>,
}

impl Shared {
    pub fn engine(&self) -> std::sync::MutexGuard<'_, Engine> {
        self.engine
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

fn random_seed() -> u64 {
    use std::hash::{BuildHasher, Hasher};
    let mut h = std::collections::hash_map::RandomState::new().build_hasher();
    h.write_u64(unix_ms().unwrap_or(0));
    h.finish()
}

fn endpoint(relay: &super::LocalRelay) -> Link {
    Link {
        relay: relay.url.clone(),
        fingerprint: Some(relay.pin.clone()),
        broadcast: String::new(),
    }
}

fn publish(
    origin: &origin::Producer,
    name: &str,
) -> Result<(moq_net::broadcast::Producer, track::Producer)> {
    let broadcast = origin.create_broadcast(name)?;
    let track = broadcast.create_track(TRACK, None)?;
    broadcast.announce(Default::default())?;
    Ok((broadcast, track))
}

async fn subscribe(origin: &origin::Consumer, name: &str) -> Result<track::Subscriber> {
    let mut announces = origin.announced();
    while let Some(update) = announces.next().await {
        if update.prefix.as_str() == name && update.kind.is_active() {
            let broadcast = origin.request_broadcast(name).await?;
            return Ok(broadcast.track(TRACK)?.subscribe(None).await?);
        }
    }
    anyhow::bail!("broadcast withdrawn")
}

/// Write a batch of lines as one group, one frame per line.
fn send_lines(track: &track::Producer, lines: &[String]) -> Result<()> {
    if lines.is_empty() {
        return Ok(());
    }
    let mut group = track.append_group()?;
    for line in lines {
        group.write_frame(Timestamp::now(), line.clone().into_bytes())?;
    }
    group.finish()?;
    Ok(())
}

/// Read every line from a subscription until it ends, passing each to `each`.
async fn read_lines(
    origin: &origin::Consumer,
    name: &str,
    mut each: impl FnMut(String),
) -> Result<()> {
    let mut track = subscribe(origin, name).await?;
    while let Some(mut group) = track.recv_group().await? {
        while let Some(frame) = group.read_frame().await? {
            if frame.payload.is_empty() || frame.payload.len() > proto::MAX_LINE {
                continue;
            }
            if let Ok(text) = std::str::from_utf8(&frame.payload) {
                each(text.to_string());
            }
        }
    }
    Ok(())
}

/// The radio link: joins the FlatSat's relay to the ground relay while `link` is true.
async fn bridge(
    spacecraft: origin::Producer,
    ground: Link,
    mut link: watch::Receiver<bool>,
) -> Result<()> {
    let downlink = spacecraft.scope("", &Patterns::from(Pattern::subtree(DOWNLINK)?))?;
    let uplink = spacecraft.scope("", &Patterns::from(Pattern::subtree(UPLINK)?))?;
    let client = connect(&ground)?
        .with_publisher(downlink.consume())
        .with_subscriber(uplink);
    loop {
        link.wait_for(|up| *up).await?;
        let session = client.connect(ground.relay.clone());
        tokio::select! {
            changed = async { link.wait_for(|up| !*up).await.map(|_| ()) } => { changed?; }
            _ = session.closed() => tokio::time::sleep(Duration::from_millis(150)).await,
        }
    }
}

/// Only these lines may reach a board, even if something upstream is wrong.
pub(crate) fn allowed_command(line: &str) -> bool {
    let mut words = line.split(' ');
    let mut word = words.next().unwrap_or_default();
    if word.chars().all(|c| c.is_ascii_digit()) && !word.is_empty() {
        if word.len() > 6 {
            return false;
        }
        word = words.next().unwrap_or_default();
    }
    let arg = words.next();
    if words.next().is_some() {
        return false;
    }
    match (word, arg) {
        (
            "PING" | "SENSE" | "STATUS" | "SAFE" | "NOMINAL" | "PHOTO" | "DOWNLINK" | "AOS" | "LOS",
            None,
        ) => true,
        ("RATE", Some(s)) => proto::RATES.iter().any(|r| r.to_string() == s),
        _ => false,
    }
}

enum Craft {
    Sim(SimCraft),
    Bench {
        write: std::fs::File,
        lines: std::sync::mpsc::Receiver<String>,
    },
}

impl Craft {
    fn bench(device: &std::path::Path) -> Result<Self> {
        let read = std::fs::File::open(device).with_context(|| {
            format!(
                "open {} (set its speed first: stty -F {} 115200 raw -echo)",
                device.display(),
                device.display()
            )
        })?;
        let write = std::fs::OpenOptions::new()
            .write(true)
            .open(device)
            .with_context(|| format!("open {} for writing", device.display()))?;
        let (tx, rx) = std::sync::mpsc::sync_channel(512);
        std::thread::spawn(move || {
            let mut reader = BufReader::new(read);
            let mut buf = Vec::new();
            loop {
                buf.clear();
                match reader
                    .by_ref()
                    .take(proto::MAX_LINE as u64 + 1)
                    .read_until(b'\n', &mut buf)
                {
                    Ok(0) => break,
                    Ok(_) => {
                        if buf.len() > proto::MAX_LINE {
                            // skip the rest of an over-long line
                            let mut sink = Vec::new();
                            let _ = reader.read_until(b'\n', &mut sink);
                            continue;
                        }
                        let line = String::from_utf8_lossy(&buf).trim().to_string();
                        if !line.is_empty() && tx.try_send(line).is_err() {
                            // the station is behind: drop rather than block the board
                        }
                    }
                    Err(_) => break,
                }
            }
            eprintln!("Bench CubeSat serial port closed.");
        });
        Ok(Self::Bench { write, lines: rx })
    }

    fn command(&mut self, line: &str, now_ms: u64) -> Vec<String> {
        match self {
            Self::Sim(sim) => sim.command(line, now_ms),
            Self::Bench { write, .. } => {
                if let Err(error) = write!(write, "{line}\r\n").and_then(|_| write.flush()) {
                    eprintln!("Could not write to the bench CubeSat: {error}");
                }
                vec![]
            }
        }
    }

    fn tick(&mut self, now_ms: u64, world: &World) -> Vec<String> {
        match self {
            Self::Sim(sim) => sim.tick(now_ms, world),
            Self::Bench { lines, .. } => lines.try_iter().take(256).collect(),
        }
    }
}

/// The FlatSat side: runs the craft, publishes what it says, obeys what reaches it.
async fn flatsat(
    relay: Link,
    mut craft: Craft,
    world: watch::Receiver<World>,
    mut visible: watch::Receiver<bool>,
) -> Result<()> {
    let origin = moq_tokio::origin::spawn();
    let (_broadcast, downlink) = publish(&origin, DOWNLINK)?;
    let client = connect(&relay)?
        .with_publisher(&origin)
        .with_subscriber(origin.clone());
    let _session = client.connect(relay.relay);
    let consumer = origin.consume();
    let (tx, mut rx) = mpsc::channel::<String>(64);
    tokio::spawn(async move {
        loop {
            let tx = tx.clone();
            let _ = read_lines(&consumer, UPLINK, |line| {
                let _ = tx.try_send(line);
            })
            .await;
            tokio::time::sleep(Duration::from_millis(200)).await;
        }
    });
    let mut ticker = tokio::time::interval(TICK);
    let mut budget = CRAFT_COMMANDS_PER_S;
    let mut budget_at = unix_ms()?;
    let mut was_visible = false;
    // Start out of view: the board stores readings until the first AOS.
    craft.command("LOS", unix_ms()?);
    loop {
        tokio::select! {
            _ = ticker.tick() => {}
            _ = visible.changed() => {}
            Some(line) = rx.recv() => {
                let now = unix_ms()?;
                if now - budget_at >= 1000 { budget = CRAFT_COMMANDS_PER_S; budget_at = now; }
                if budget == 0 || !allowed_command(&line) {
                    eprintln!("FlatSat ignored a command: {line:?}");
                    continue;
                }
                budget -= 1;
                let out = craft.command(&line, now);
                send_lines(&downlink, &out)?;
                continue;
            }
        }
        let now = unix_ms()?;
        // The satellite setting: like the firmware's ORBIT timer, the station tells the
        // board it is out of view, so it stores readings until the ground sends AOS.
        let in_view = *visible.borrow();
        if in_view != was_visible {
            was_visible = in_view;
            if !in_view {
                let out = craft.command("LOS", now);
                send_lines(&downlink, &out)?;
            }
        }
        let snapshot = world.borrow().clone();
        let out = craft.tick(now, &snapshot);
        send_lines(&downlink, &out)?;
    }
}

pub(crate) async fn run(args: MissionArgs) -> Result<()> {
    let ground = start_relay(0).await?;
    let spacecraft = start_relay(0).await?;
    let ground_link = endpoint(&ground);
    let source = if args.device.is_some() {
        Source::Bench
    } else {
        Source::Sim
    };
    let craft = match &args.device {
        Some(device) => Craft::bench(device)?,
        None => Craft::Sim(SimCraft::new(unix_ms()?)),
    };
    let seed = random_seed();
    let crew_code = format!("{:06}", seed % 1_000_000);
    let shared = Arc::new(Shared {
        engine: Mutex::new(Engine::new(source, seed)),
        crew_code,
        lan: args.lan,
        port: args.port,
        device: args.device.as_ref().map(|d| d.display().to_string()),
    });
    let (link_tx, link_rx) = watch::channel(false);
    let (visible_tx, visible_rx) = watch::channel(false);
    let (world_tx, world_rx) = watch::channel(World::default());

    let _bridge = tokio::spawn(report(
        "Radio link",
        bridge(spacecraft.origin.clone(), ground_link.clone(), link_rx),
    ));
    let _flatsat = tokio::spawn(report(
        "FlatSat",
        flatsat(endpoint(&spacecraft), craft, world_rx, visible_rx),
    ));

    // The ground console: publishes uplink, hears downlink through the bridge.
    let origin = moq_tokio::origin::spawn();
    let (_broadcast, uplink) = publish(&origin, UPLINK)?;
    let ground_client = connect(&ground_link)?
        .with_publisher(&origin)
        .with_subscriber(origin.clone());
    let _session = ground_client.connect(ground_link.relay.clone());
    let consumer = origin.consume();
    let hear = shared.clone();
    tokio::spawn(async move {
        loop {
            let _ = read_lines(&consumer, DOWNLINK, |line| hear.engine().on_line(&line)).await;
            tokio::time::sleep(Duration::from_millis(150)).await;
        }
    });
    let clock = shared.clone();
    tokio::spawn(report("Mission clock", async move {
        let mut ticker = tokio::time::interval(TICK);
        loop {
            ticker.tick().await;
            let (lines, link, visible, world) = {
                let mut e = clock.engine();
                e.tick(unix_ms()?);
                (e.take_lines(), e.link_up(), e.visible(), e.world())
            };
            link_tx.send_if_modified(|v| std::mem::replace(v, link) != link);
            visible_tx.send_if_modified(|v| std::mem::replace(v, visible) != visible);
            world_tx.send_if_modified(|v| {
                if *v != world {
                    *v = world;
                    true
                } else {
                    false
                }
            });
            send_lines(&uplink, &lines)?;
        }
    }));
    web::serve(shared).await
}

async fn report(name: &str, task: impl Future<Output = Result<()>>) {
    if let Err(error) = task.await {
        eprintln!("{name} stopped: {error:#}. Restart Mission Control.");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_bounded_commands_reach_the_board() {
        for ok in [
            "12 PING",
            "SENSE",
            "3 RATE 5",
            "4 RATE 10",
            "AOS",
            "LOS",
            "999999 SAFE",
        ] {
            assert!(allowed_command(ok), "{ok}");
        }
        for bad in [
            "RATE 60",
            "RATE 0",
            "5 ORBIT 10 10",
            "CAL 250",
            "TIME 2026",
            "PING PING",
            "1234567 PING",
            "RECACK 3",
            "",
            "12",
            "SAFE\nCAL 1",
        ] {
            assert!(!allowed_command(bad), "{bad}");
        }
    }
}
