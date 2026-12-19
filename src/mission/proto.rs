//! The bench CubeSat's serial line protocol, as written by `firmware/arduino-cubesat` and
//! `firmware/xiao-cubesat` (see docs/bench-cubesats.md). The simulated FlatSat speaks the
//! same lines, so the game cannot tell the two apart except by the data label.
//!
//! Only the commands in [`Uplink`] can be sent. Each one is numbered so the firmware's
//! duplicate check works, and every argument is bounded here before it is formatted.

use std::collections::BTreeMap;

/// Longest line accepted from the CubeSat. The firmware's own buffer is smaller.
pub const MAX_LINE: usize = 512;

/// One line from the CubeSat, parsed.
#[derive(Clone, Debug, PartialEq)]
pub enum Downlink {
    /// `CSC1 seq=.. mode=.. key=value ...`: a live reading.
    Live(Fields),
    /// `REC seq=..`: a reading stored while out of contact.
    Stored(Fields),
    /// `ACK <id> <CMD> ...`
    Ack {
        id: Option<u64>,
        command: String,
        fields: Fields,
    },
    /// `NAK <id> <CMD> <why>`
    Nak {
        id: Option<u64>,
        command: String,
        why: String,
    },
    /// `EVT mode=SAFE reason=..` or `EVT AOS stored=..`
    Event(Fields, String),
    /// `BCN <name> mode=..`
    Beacon(Fields),
    /// `IMG BEGIN id=.. bytes=.. crc32=..`, `IMG <offset> <hex>`, `IMG END`
    ImageBegin {
        id: u64,
        bytes: usize,
        crc32: u32,
    },
    ImageChunk {
        offset: usize,
        data: Vec<u8>,
    },
    ImageEnd,
    /// `# bench: ...` notes and anything else: shown to the crew, never acted on.
    Note(String),
}

/// `key=value` fields. Numbers stay as text until read with [`Fields::num`].
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Fields(pub BTreeMap<String, String>);

impl Fields {
    fn parse<'a>(words: impl Iterator<Item = &'a str>) -> Self {
        let mut map = BTreeMap::new();
        for word in words {
            if let Some((key, value)) = word.split_once('=')
                && !key.is_empty()
                && key.len() <= 24
                && (value.len() <= 40 || matches!(key, "parts" | "sensors"))
            {
                map.insert(key.to_ascii_lowercase(), value.to_string());
            }
        }
        Self(map)
    }

    pub fn num(&self, key: &str) -> Option<i64> {
        self.0.get(key).and_then(|v| v.parse().ok())
    }

    pub fn text(&self, key: &str) -> Option<&str> {
        self.0.get(key).map(String::as_str)
    }

    pub fn has(&self, key: &str) -> bool {
        self.0.contains_key(key)
    }
}

fn id(word: Option<&str>) -> Option<u64> {
    word.and_then(|w| w.parse().ok())
}

/// Parse one line. Never fails: unknown lines become notes.
pub fn parse(line: &str) -> Downlink {
    let line = line.trim();
    if line.len() > MAX_LINE {
        return Downlink::Note("line too long, ignored".into());
    }
    let mut words = line.split_ascii_whitespace();
    match words.next() {
        Some("CSC1") => Downlink::Live(Fields::parse(words)),
        Some("REC") => Downlink::Stored(Fields::parse(words)),
        Some("BCN") => {
            words.next();
            Downlink::Beacon(Fields::parse(words))
        }
        Some("EVT") => {
            let rest: Vec<&str> = words.collect();
            let kind = rest
                .first()
                .filter(|w| !w.contains('='))
                .map(|w| w.to_string())
                .unwrap_or_default();
            Downlink::Event(Fields::parse(rest.into_iter()), kind)
        }
        Some("ACK") => {
            let id = id(words.next());
            let command = words.next().unwrap_or_default().to_string();
            let mut fields = Fields::parse(words);
            if command == "STATUS"
                && let Some(inventory) = fields.text("sensors").or_else(|| fields.text("parts"))
            {
                // The Arduino lists its colour sensor, the XIAO names the actual part.
                let sensors = inventory
                    .split(',')
                    .map(|item| match item {
                        "color" | "tsl2561" => "light",
                        other => other,
                    })
                    .collect::<Vec<_>>()
                    .join(",");
                fields.0.insert("sensors".into(), sensors);
            }
            Downlink::Ack {
                id,
                command,
                fields,
            }
        }
        Some("NAK") => {
            let id = id(words.next());
            let command = words.next().unwrap_or_default().to_string();
            let why: Vec<&str> = words.collect();
            Downlink::Nak {
                id,
                command,
                why: why.join(" "),
            }
        }
        Some("IMG") => match words.next() {
            Some("BEGIN") => {
                let fields = Fields::parse(words);
                let bytes = fields.num("bytes").unwrap_or(0).clamp(0, 256 * 1024) as usize;
                let crc32 = fields
                    .text("crc32")
                    .and_then(|v| u32::from_str_radix(v, 16).ok())
                    .unwrap_or(0);
                let Some(id) = id(fields.text("id")) else {
                    return Downlink::Note("IMG BEGIN without command ID".into());
                };
                Downlink::ImageBegin { id, bytes, crc32 }
            }
            Some("END") => Downlink::ImageEnd,
            Some(offset) => {
                let (Ok(offset), Some(hex)) = (offset.parse::<usize>(), words.next()) else {
                    return Downlink::Note("bad IMG line".into());
                };
                match decode_hex(hex) {
                    Some(data) => Downlink::ImageChunk { offset, data },
                    None => Downlink::Note("bad IMG line".into()),
                }
            }
            None => Downlink::Note("bad IMG line".into()),
        },
        _ => Downlink::Note(
            line.trim_start_matches('#')
                .trim()
                .chars()
                .take(160)
                .collect(),
        ),
    }
}

fn decode_hex(hex: &str) -> Option<Vec<u8>> {
    if !hex.len().is_multiple_of(2)
        || hex.len() > 256
        || !hex.bytes().all(|b| b.is_ascii_hexdigit())
    {
        return None;
    }
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).ok())
        .collect()
}

/// CRC-32 (IEEE), as the XIAO firmware prints it for a photo.
pub fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xffff_ffff_u32;
    for &byte in data {
        crc ^= u32::from(byte);
        for _ in 0..8 {
            crc = if crc & 1 != 0 {
                (crc >> 1) ^ 0xedb8_8320
            } else {
                crc >> 1
            };
        }
    }
    !crc
}

/// Reading intervals the crew may choose. The firmware accepts 1 to 60 s; the game
/// offers three so a command can never ask for anything else.
pub const RATES: [u8; 3] = [1, 5, 10];

/// The only commands that can reach the CubeSat. There is no free-text path.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Uplink {
    Ping,
    Sense,
    Status,
    Safe,
    Nominal,
    Rate(u8),
    Photo,
    Downlink,
}

impl Uplink {
    /// The command line, numbered. Returns None for an argument outside its bounds.
    pub fn line(self, id: u64) -> Option<String> {
        let word = match self {
            Self::Ping => "PING".to_string(),
            Self::Sense => "SENSE".to_string(),
            Self::Status => "STATUS".to_string(),
            Self::Safe => "SAFE".to_string(),
            Self::Nominal => "NOMINAL".to_string(),
            Self::Rate(s) if RATES.contains(&s) => format!("RATE {s}"),
            Self::Rate(_) => return None,
            Self::Photo => "PHOTO".to_string(),
            Self::Downlink => "DOWNLINK".to_string(),
        };
        Some(format!("{} {word}", id % 1_000_000))
    }

    pub fn word(self) -> &'static str {
        match self {
            Self::Ping => "PING",
            Self::Sense => "SENSE",
            Self::Status => "STATUS",
            Self::Safe => "SAFE",
            Self::Nominal => "NOMINAL",
            Self::Rate(_) => "RATE",
            Self::Photo => "PHOTO",
            Self::Downlink => "DOWNLINK",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_firmware_lines() {
        let Downlink::Live(f) = parse(
            "CSC1 seq=42 t_ms=61000 mode=NOMINAL temp_mc=23410 volt_mv=3297 light_lux=460 gx_mdps=-1200",
        ) else {
            panic!()
        };
        assert_eq!(f.num("seq"), Some(42));
        assert_eq!(f.text("mode"), Some("NOMINAL"));
        assert_eq!(f.num("gx_mdps"), Some(-1200));
        assert_eq!(
            parse("ACK 7 RATE rate_ms=5000"),
            Downlink::Ack {
                id: Some(7),
                command: "RATE".into(),
                fields: Fields::parse(["rate_ms=5000"].into_iter())
            }
        );
        assert_eq!(
            parse("NAK 9 NOMINAL rail still low"),
            Downlink::Nak {
                id: Some(9),
                command: "NOMINAL".into(),
                why: "rail still low".into()
            }
        );
        assert_eq!(
            parse("NAK - LINE too long"),
            Downlink::Nak {
                id: None,
                command: "LINE".into(),
                why: "too long".into()
            }
        );
        let Downlink::Event(f, kind) = parse("EVT AOS stored=3 dropped=0") else {
            panic!()
        };
        assert_eq!((kind.as_str(), f.num("stored")), ("AOS", Some(3)));
        assert!(
            matches!(parse("IMG 48 FFD8"), Downlink::ImageChunk { offset: 48, ref data } if data == &[0xff, 0xd8])
        );
        assert!(matches!(
            parse("IMG BEGIN id=3 n=1 bytes=900 crc32=1A2B"),
            Downlink::ImageBegin {
                id: 3,
                bytes: 900,
                crc32: 0x1a2b
            }
        ));
        assert!(matches!(parse("# bench: boot"), Downlink::Note(_)));
        assert!(matches!(parse(&"x".repeat(600)), Downlink::Note(_)));
    }

    #[test]
    fn bad_image_digits_do_not_interrupt_the_downlink() {
        let damaged = String::from_utf8_lossy(b"IMG 0 \xffFD8");
        for row in [&*damaged, "IMG 0 ＦFD8", "IMG 0 +F", "IMG 0 123"] {
            assert!(matches!(parse(row), Downlink::Note(_)), "{row:?}");
        }
        assert!(matches!(
            parse("IMG 0 ffD8"),
            Downlink::ImageChunk { offset: 0, data } if data == [0xff, 0xd8]
        ));
    }

    #[test]
    fn uplink_is_bounded_and_numbered() {
        assert_eq!(Uplink::Rate(5).line(12).as_deref(), Some("12 RATE 5"));
        assert_eq!(Uplink::Rate(0).line(1), None);
        assert_eq!(Uplink::Rate(60).line(1), None);
        assert_eq!(Uplink::Safe.line(3).as_deref(), Some("3 SAFE"));
    }

    #[test]
    fn crc_matches_reference() {
        assert_eq!(crc32(b"123456789"), 0xcbf4_3926);
    }
}
