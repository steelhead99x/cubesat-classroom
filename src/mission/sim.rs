//! The simulated FlatSat: a stand-in for the bench CubeSat when no board is plugged in.
//!
//! It answers the same commands with the same lines as `firmware/arduino-cubesat` and
//! `firmware/xiao-cubesat`: numbered ACK and NAK with the duplicate check, SAFE and
//! NOMINAL (refused while the rail is low), RATE, store-and-forward between LOS and AOS,
//! a beacon every 10 s, and PHOTO then DOWNLINK as IMG hex lines. What it measures comes
//! from the game's world model (sunlight, battery, spin, a failed sensor), so every value
//! it sends is labelled "desk simulation".

use std::collections::VecDeque;

/// What the world model tells the simulated sensors.
#[derive(Clone, Debug, PartialEq)]
pub struct World {
    pub sunlit: bool,
    /// Modelled battery voltage, 1-cell lithium: 3300 (empty) to 4200 mV (full).
    pub battery_mv: u32,
    /// Spin rate about the worst axis, degrees per second.
    pub spin_dps: f64,
    /// A sensor that has stopped answering: "light" or "temp".
    pub failed: Option<&'static str>,
    /// Over the photo target on the ground track.
    pub over_target: bool,
}

impl Default for World {
    fn default() -> Self {
        Self {
            sunlit: true,
            battery_mv: 3900,
            spin_dps: 0.4,
            failed: None,
            over_target: false,
        }
    }
}

/// Below this the simulated rail refuses NOMINAL and drops into SAFE on its own, as the
/// Arduino firmware does with SAFE_BELOW_MV.
pub const SAFE_BELOW_MV: u32 = 3550;
const NOMINAL_PERIOD_MS: u64 = 1000;
const SAFE_PERIOD_MS: u64 = 10_000;
const BEACON_MS: u64 = 10_000;
const STORE: usize = 64;
const IMG_CHUNK: usize = 48;
/// IMG lines sent per tick (the station ticks every 100 ms).
const IMG_LINES_PER_TICK: usize = 60;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Mode {
    Nominal,
    Safe,
}

impl Mode {
    fn name(self) -> &'static str {
        match self {
            Self::Nominal => "NOMINAL",
            Self::Safe => "SAFE",
        }
    }
}

pub struct SimCraft {
    mode: Mode,
    period_ms: u64,
    in_contact: bool,
    seq: u64,
    started_ms: u64,
    last_sample_ms: u64,
    last_beacon_ms: u64,
    store: VecDeque<String>,
    dropped: u64,
    recent: VecDeque<u64>,
    temp_mc: f64,
    photo: Vec<u8>,
    photos: u64,
    downlink: Option<usize>,
    world: World,
    noise: u64,
}

impl SimCraft {
    pub fn new(now_ms: u64) -> Self {
        Self {
            mode: Mode::Nominal,
            period_ms: NOMINAL_PERIOD_MS,
            in_contact: false,
            seq: 0,
            started_ms: now_ms,
            last_sample_ms: now_ms,
            last_beacon_ms: now_ms,
            store: VecDeque::new(),
            dropped: 0,
            recent: VecDeque::new(),
            temp_mc: 21_500.0,
            photo: Vec::new(),
            photos: 0,
            downlink: None,
            world: World::default(),
            noise: now_ms | 1,
        }
    }

    fn jitter(&mut self, span: i64) -> i64 {
        // xorshift: small, repeatable sensor noise
        self.noise ^= self.noise << 13;
        self.noise ^= self.noise >> 7;
        self.noise ^= self.noise << 17;
        (self.noise % (2 * span as u64 + 1)) as i64 - span
    }

    fn set_mode(&mut self, mode: Mode, why: &str, out: &mut Vec<String>) {
        if mode == self.mode {
            return;
        }
        self.mode = mode;
        self.period_ms = if mode == Mode::Safe {
            SAFE_PERIOD_MS
        } else {
            NOMINAL_PERIOD_MS
        };
        out.push(format!("EVT mode={} reason={why}", mode.name()));
    }

    fn sample(&mut self, now_ms: u64) -> String {
        self.seq += 1;
        let w = self.world.clone();
        let mut line = format!(
            "seq={} t_ms={} mode={}",
            self.seq,
            now_ms - self.started_ms,
            self.mode.name()
        );
        if w.failed != Some("temp") {
            line += &format!(" temp_mc={}", self.temp_mc.round() as i64 + self.jitter(40));
        }
        line += &format!(" volt_mv={}", i64::from(w.battery_mv) + self.jitter(6));
        line += &format!(" pressure_pa={}", 101_325 + self.jitter(20));
        if w.failed != Some("light") {
            let lux = if w.sunlit {
                420 + self.jitter(25)
            } else {
                3 + self.jitter(2).abs()
            };
            line += &format!(" light_lux={lux}");
        }
        let spin = (w.spin_dps * 1000.0) as i64;
        let (gx, gy, gz) = (
            spin + self.jitter(150),
            spin / 3 + self.jitter(150),
            self.jitter(150),
        );
        line += &format!(
            " ax_mg={} ay_mg={} az_mg={}",
            self.jitter(20),
            self.jitter(20),
            1000 + self.jitter(20)
        );
        line += &format!(" gx_mdps={gx} gy_mdps={gy} gz_mdps={gz}");
        line
    }

    /// Update the world model and run the clock. Returns lines the CubeSat sends.
    pub fn tick(&mut self, now_ms: u64, world: &World) -> Vec<String> {
        let mut out = Vec::new();
        self.world = world.clone();
        let target = if world.sunlit { 24_000.0 } else { 9_000.0 };
        self.temp_mc += (target - self.temp_mc) * 0.004;
        if let Some(offset) = self.downlink {
            let mut at = offset;
            for _ in 0..IMG_LINES_PER_TICK {
                if at >= self.photo.len() {
                    out.push("IMG END".into());
                    self.downlink = None;
                    break;
                }
                let end = (at + IMG_CHUNK).min(self.photo.len());
                let hex: String = self.photo[at..end]
                    .iter()
                    .map(|b| format!("{b:02X}"))
                    .collect();
                out.push(format!("IMG {at} {hex}"));
                at = end;
            }
            if self.downlink.is_some() {
                self.downlink = Some(at);
            }
        }
        if now_ms.saturating_sub(self.last_sample_ms) >= self.period_ms {
            self.last_sample_ms = now_ms;
            if self.mode == Mode::Nominal && world.battery_mv < SAFE_BELOW_MV {
                self.set_mode(Mode::Safe, "rail_low", &mut out);
            }
            let reading = self.sample(now_ms);
            if self.in_contact {
                out.push(format!("CSC1 {reading}"));
            } else {
                if self.store.len() == STORE {
                    self.store.pop_front();
                    self.dropped += 1;
                }
                // Stored frames carry fewer fields, like the firmware's Frame struct.
                let short: Vec<&str> = reading
                    .split(' ')
                    .filter(|f| {
                        ["seq", "t_ms", "temp_mc", "volt_mv", "pressure_pa"]
                            .iter()
                            .any(|k| f.starts_with(&format!("{k}=")))
                    })
                    .collect();
                self.store.push_back(format!("REC {}", short.join(" ")));
            }
        }
        if self.in_contact && now_ms.saturating_sub(self.last_beacon_ms) >= BEACON_MS {
            self.last_beacon_ms = now_ms;
            out.push(format!(
                "BCN SIM-1 mode={} seq={} uptime_s={}",
                self.mode.name(),
                self.seq,
                (now_ms - self.started_ms) / 1000
            ));
        }
        out
    }

    fn sensors(&self) -> String {
        let mut list = vec![];
        if self.world.failed != Some("temp") {
            list.push("temp");
        }
        list.push("pressure");
        if self.world.failed != Some("light") {
            list.push("light");
        }
        list.push("imu");
        list.push("camera");
        list.push("rail");
        list.join(",")
    }

    /// One command line from the ground. Returns the CubeSat's reply lines.
    pub fn command(&mut self, line: &str, now_ms: u64) -> Vec<String> {
        let mut out = Vec::new();
        let upper = line.trim().to_ascii_uppercase();
        let mut words = upper.split_ascii_whitespace();
        let Some(mut word) = words.next() else {
            return out;
        };
        let mut id: Option<u64> = None;
        if word.chars().next().is_some_and(|c| c.is_ascii_digit()) {
            id = word.parse().ok();
            let Some(next) = words.next() else { return out };
            word = next;
        }
        let arg = words.next();
        let tag = id.map_or("-".to_string(), |i| i.to_string());
        if !self.in_contact {
            if word == "AOS" {
                self.in_contact = true;
                out.push(format!(
                    "EVT AOS stored={} dropped={}",
                    self.store.len(),
                    self.dropped
                ));
                out.extend(self.store.drain(..));
                self.dropped = 0;
                out.push(format!("ACK {tag} AOS"));
            }
            return out;
        }
        if let Some(i) = id {
            if self.recent.contains(&i) {
                out.push(format!("NAK {tag} {word} duplicate"));
                return out;
            }
            if self.recent.len() == 8 {
                self.recent.pop_front();
            }
            self.recent.push_back(i);
        }
        match word {
            "PING" => out.push(format!("ACK {tag} PING seq={}", self.seq)),
            "SENSE" => {
                out.push(format!("ACK {tag} SENSE"));
                let reading = self.sample(now_ms);
                out.push(format!("CSC1 {reading}"));
            }
            "STATUS" => out.push(format!(
                "ACK {tag} STATUS mode={} rate_ms={} stored={} uptime_s={} sensors={}",
                self.mode.name(),
                self.period_ms,
                self.store.len(),
                (now_ms - self.started_ms) / 1000,
                self.sensors()
            )),
            "RATE" => {
                let s: u64 = arg.and_then(|a| a.parse().ok()).unwrap_or(0);
                if !(1..=60).contains(&s) {
                    out.push(format!("NAK {tag} RATE use 1 to 60 seconds"));
                } else if self.mode == Mode::Safe {
                    out.push(format!("NAK {tag} RATE safe mode keeps 10 s"));
                } else {
                    self.period_ms = s * 1000;
                    out.push(format!("ACK {tag} RATE rate_ms={}", self.period_ms));
                }
            }
            "SAFE" => {
                out.push(format!("ACK {tag} SAFE"));
                self.set_mode(Mode::Safe, "command", &mut out);
            }
            "NOMINAL" => {
                if self.mode != Mode::Safe {
                    out.push(format!("NAK {tag} NOMINAL already nominal"));
                } else if self.world.battery_mv < SAFE_BELOW_MV {
                    out.push(format!("NAK {tag} NOMINAL rail still low"));
                } else {
                    out.push(format!("ACK {tag} NOMINAL"));
                    self.set_mode(Mode::Nominal, "command", &mut out);
                }
            }
            "LOS" => {
                out.push(format!("ACK {tag} LOS"));
                self.in_contact = false;
                self.downlink = None;
            }
            "AOS" => out.push(format!("NAK {tag} AOS already in contact")),
            "PHOTO" => {
                if self.downlink.is_some() {
                    out.push(format!(
                        "NAK {tag} PHOTO downlink in progress; wait for IMG END"
                    ));
                } else {
                    self.photos += 1;
                    self.photo = picture(&self.world, self.photos).unwrap_or_default();
                    out.push(format!(
                        "ACK {tag} PHOTO n={} bytes={} crc32={:X}",
                        self.photos,
                        self.photo.len(),
                        super::proto::crc32(&self.photo)
                    ));
                }
            }
            "DOWNLINK" => {
                if self.photo.is_empty() {
                    out.push(format!("NAK {tag} DOWNLINK no photo yet; send PHOTO first"));
                } else {
                    out.push(format!("ACK {tag} DOWNLINK"));
                    out.push(format!(
                        "IMG BEGIN id={tag} n={} bytes={} crc32={:X}",
                        self.photos,
                        self.photo.len(),
                        super::proto::crc32(&self.photo)
                    ));
                    self.downlink = Some(0);
                }
            }
            other => out.push(format!("NAK {tag} {other} unknown command; try HELP")),
        }
        out
    }
}

/// A 320 x 240 picture of what the camera would see: the Earth's limb, clouds and the
/// target coastline when over it, dark in eclipse, smeared when the FlatSat is spinning.
pub fn picture(world: &World, n: u64) -> anyhow::Result<Vec<u8>> {
    let (w, h) = (320u32, 240u32);
    let smear = (world.spin_dps / 2.0).clamp(0.0, 24.0) as i32;
    let light = if world.sunlit { 1.0 } else { 0.12 };
    let base = image::RgbImage::from_fn(w, h, |x, y| {
        let (fx, fy) = (x as f64, y as f64);
        // limb: a large circle whose top edge crosses the frame
        let dx = fx - 160.0;
        let dy = fy - 760.0;
        let r = (dx * dx + dy * dy).sqrt();
        let px = if r < 600.0 {
            let cloud = ((fx * 0.07 + n as f64).sin() * (fy * 0.11).cos()
                + (fx * 0.023 - fy * 0.05).sin())
                > 0.9;
            let coast = world.over_target
                && ((fx - 150.0) * 0.02).sin() * 30.0 + 150.0 < fy
                && fx > 110.0
                && fx < 230.0;
            if cloud {
                [235.0, 240.0, 245.0]
            } else if coast {
                [176.0, 152.0, 96.0]
            } else {
                [32.0, 92.0, 160.0]
            }
        } else if r < 612.0 {
            [120.0, 180.0, 255.0]
        } else {
            [4.0, 6.0, 16.0]
        };
        image::Rgb(px.map(|c| (c * light) as u8))
    });
    let img = if smear > 0 {
        image::RgbImage::from_fn(w, h, |x, y| {
            let mut acc = [0u32; 3];
            let mut count = 0;
            for k in -smear..=smear {
                let sx = (x as i32 + k).clamp(0, w as i32 - 1) as u32;
                let sy = (y as i32 + k / 2).clamp(0, h as i32 - 1) as u32;
                let p = base.get_pixel(sx, sy).0;
                for c in 0..3 {
                    acc[c] += u32::from(p[c]);
                }
                count += 1;
            }
            image::Rgb(acc.map(|c| (c / count) as u8))
        })
    } else {
        base
    };
    let mut jpeg = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 55).encode_image(&img)?;
    Ok(jpeg)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn contact(c: &mut SimCraft) {
        let out = c.command("1 AOS", 0);
        assert!(out.iter().any(|l| l.starts_with("ACK 1 AOS")));
    }

    #[test]
    fn answers_like_the_firmware() {
        let mut c = SimCraft::new(0);
        assert!(
            c.command("2 PING", 10).is_empty(),
            "out of contact: nothing heard"
        );
        contact(&mut c);
        assert_eq!(c.command("2 PING", 10), vec!["ACK 2 PING seq=0"]);
        assert_eq!(c.command("2 PING", 20), vec!["NAK 2 PING duplicate"]);
        assert_eq!(
            c.command("3 NOMINAL", 20),
            vec!["NAK 3 NOMINAL already nominal"]
        );
        assert_eq!(
            c.command("4 SAFE", 20),
            vec!["ACK 4 SAFE", "EVT mode=SAFE reason=command"]
        );
        assert_eq!(
            c.command("5 RATE 5", 20),
            vec!["NAK 5 RATE safe mode keeps 10 s"]
        );
        c.tick(
            30,
            &World {
                battery_mv: 3400,
                ..World::default()
            },
        );
        assert_eq!(
            c.command("6 NOMINAL", 40),
            vec!["NAK 6 NOMINAL rail still low"]
        );
        c.tick(
            50,
            &World {
                battery_mv: 3800,
                ..World::default()
            },
        );
        assert_eq!(
            c.command("7 NOMINAL", 60),
            vec!["ACK 7 NOMINAL", "EVT mode=NOMINAL reason=command"]
        );
        assert_eq!(c.command("8 RATE 5", 70), vec!["ACK 8 RATE rate_ms=5000"]);
    }

    #[test]
    fn stores_out_of_contact_and_forwards_on_aos() {
        let mut c = SimCraft::new(0);
        let w = World::default();
        for t in 1..=3 {
            assert!(c.tick(t * 1000, &w).is_empty());
        }
        let out = c.command("9 AOS", 3100);
        assert_eq!(out[0], "EVT AOS stored=3 dropped=0");
        assert_eq!(out.iter().filter(|l| l.starts_with("REC ")).count(), 3);
    }

    #[test]
    fn drops_to_safe_on_low_rail_and_hides_failed_sensor() {
        let mut c = SimCraft::new(0);
        contact(&mut c);
        let out = c.tick(
            1000,
            &World {
                battery_mv: 3400,
                failed: Some("light"),
                ..World::default()
            },
        );
        assert!(out.iter().any(|l| l == "EVT mode=SAFE reason=rail_low"));
        let live = out.iter().find(|l| l.starts_with("CSC1")).unwrap();
        assert!(live.contains("mode=SAFE"), "{live}");
        assert!(!live.contains("light_lux"));
        let status = c.command("10 STATUS", 1100);
        assert!(status[0].contains("mode=SAFE rate_ms=10000"));
        assert!(!status[0].contains("light"), "{status:?}");
    }

    #[test]
    fn photo_downlinks_as_img_lines_with_matching_crc() {
        let mut c = SimCraft::new(0);
        contact(&mut c);
        let ack = c.command("11 PHOTO", 0);
        assert!(ack[0].starts_with("ACK 11 PHOTO"));
        let mut lines = c.command("12 DOWNLINK", 0);
        for t in 1..200 {
            lines.extend(c.tick(t * 10, &World::default()));
            if lines.iter().any(|l| l == "IMG END") {
                break;
            }
        }
        let mut bytes = Vec::new();
        let mut crc = 0;
        for line in &lines {
            match super::super::proto::parse(line) {
                super::super::proto::Downlink::ImageBegin { crc32, .. } => crc = crc32,
                super::super::proto::Downlink::ImageChunk { data, .. } => bytes.extend(data),
                _ => {}
            }
        }
        assert!(bytes.starts_with(&[0xff, 0xd8]));
        assert_eq!(super::super::proto::crc32(&bytes), crc);
    }
}
