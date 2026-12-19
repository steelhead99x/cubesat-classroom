//! Scripted bench sessions: the same lesson a class runs, checked line by line.

use super::*;

fn config(timing: Timing) -> Config {
    Config {
        sat_name: "CSC-RS",
        firmware: "nano33-cubesat test",
        timing,
        lux_per_count_e5: 0,
        imu_driver: true,
    }
}

fn all_sensors() -> Present {
    Present {
        temp_humidity: true,
        pressure: true,
        color: true,
        imu: false,
    }
}

fn reading(volt_mv: i32) -> Readings {
    Readings {
        volt_mv,
        temp_mc: Some(23_410),
        humidity_mpct: Some(41_000),
        pressure_pa: Some(101_325),
        color: Some([200, 50, 60, 70]),
        ..Readings::default()
    }
}

/// A bench session: a mission, a clock, the inhibit jumper and the serial output.
struct Bench {
    m: Mission,
    now: u32,
    jumper: bool,
    rail: i32,
    out: String,
    /// How much of `out` the receiver has read and acknowledged.
    read: usize,
    /// The receiver acknowledges every REC line it reads, like the station's `--rec-log`.
    acks: bool,
}

/// The `seq` of each REC line in `text`.
fn rec_seqs(text: &str) -> Vec<u32> {
    text.lines()
        .filter(|l| l.starts_with("REC "))
        .map(|l| {
            l["REC seq=".len()..]
                .split(' ')
                .next()
                .unwrap()
                .parse()
                .unwrap()
        })
        .collect()
}

/// The receiver's side: acknowledge each REC line, in order.
fn acknowledge(m: &mut Mission, now: u32, seqs: &[u32], reply: &mut impl Write) {
    for seq in seqs {
        for b in format!("RECACK {seq}\n").bytes() {
            m.receive(b, now, &mut || reading(3300), &mut || 3300, reply);
        }
    }
}

impl Bench {
    fn new(timing: Timing, jumper: bool) -> Self {
        Self::after(ResetCause::PowerOn, timing, jumper)
    }

    fn after(reset: ResetCause, timing: Timing, jumper: bool) -> Self {
        let mut out = String::new();
        let m = Mission::boot(config(timing), all_sensors(), reset, 0, jumper, &mut out);
        Self {
            m,
            now: 0,
            jumper,
            rail: 3300,
            out,
            read: 0,
            acks: true,
        }
    }

    /// Advance the clock in 10 ms steps, polling as the firmware does.
    fn run(&mut self, ms: u32) {
        let rail = self.rail;
        for _ in 0..ms / 10 {
            self.now += 10;
            self.m
                .poll(self.now, self.jumper, &mut || reading(rail), &mut self.out);
            self.receiver_reads();
        }
    }

    /// A terminal is open and takes everything; the receiver acknowledges new REC lines.
    fn receiver_reads(&mut self) {
        let seqs = rec_seqs(&self.out[self.read..]);
        if self.acks {
            let mut reply = String::new();
            acknowledge(&mut self.m, self.now, &seqs, &mut reply);
            self.out.push_str(&reply);
        }
        self.read = self.out.len();
    }

    fn send(&mut self, line: &str) -> String {
        let start = self.out.len();
        self.feed(line.as_bytes());
        self.feed(b"\n");
        self.receiver_reads();
        self.out[start..].to_string()
    }

    fn feed(&mut self, bytes: &[u8]) {
        let rail = self.rail;
        for &b in bytes {
            self.m.receive(
                b,
                self.now,
                &mut || reading(rail),
                &mut || rail,
                &mut self.out,
            );
        }
    }

    fn take_output(&mut self) -> String {
        self.read = 0;
        std::mem::take(&mut self.out)
    }

    fn deploy(&mut self) {
        self.jumper = false;
        self.run(31_000);
        self.take_output();
    }
}

#[test]
fn boots_inhibited_with_the_jumper_and_says_so() {
    let mut b = Bench::new(Timing::Bench, true);
    let boot = b.take_output();
    assert!(boot.contains("# bench: boot CSC-RS"));
    assert!(boot.contains("timing=bench deploy_delay_s=30"));
    assert!(boot.contains("BMI270/BMM150 motion sensors not found"));
    assert!(boot.contains("mode=INHIBITED reason=rbf_jumper_installed"));
    b.run(11_000);
    assert!(b.take_output().contains("Pull the D2 jumper to deploy"));
    assert_eq!(b.m.mode(), Mode::Inhibited);
    // The radio is off: commands are not heard.
    assert!(b.send("PING").contains("command not heard"));
}

#[test]
fn deploys_after_the_timer_then_beacons_and_sends_telemetry() {
    let mut b = Bench::new(Timing::Bench, true);
    b.take_output();
    b.jumper = false;
    b.run(100);
    assert!(
        b.take_output()
            .contains("# bench: mode=DEPLOYING reason=rbf_jumper_removed")
    );
    b.run(29_000);
    assert_eq!(b.m.mode(), Mode::Deploying);
    assert!(
        !b.take_output().contains("CSC1"),
        "nothing transmitted while deploying"
    );
    b.run(1_500);
    let out = b.take_output();
    assert!(out.contains("EVT mode=NOMINAL reason=deploy_timer_done"));
    assert!(out.contains("BCN CSC-RS mode=NOMINAL"));
    b.run(1_000);
    let live = b.take_output();
    let line = live
        .lines()
        .find(|l| l.starts_with("CSC1"))
        .expect("a CSC1 line");
    for field in [
        "seq=1",
        "mode=NOMINAL",
        "temp_mc=23410",
        "volt_mv=3300",
        "pressure_pa=101325",
        "light_clear=200",
    ] {
        assert!(line.contains(field), "{field} missing from {line}");
    }
    assert!(!line.contains("light_lux"), "no lux before calibration");
}

#[test]
fn cds_timing_waits_45_minutes() {
    let mut b = Bench::new(Timing::Cds, false);
    assert!(b.take_output().contains("timing=cds deploy_delay_s=2700"));
    b.run(44 * 60_000);
    assert_eq!(b.m.mode(), Mode::Deploying);
    b.run(60_000 + 100);
    assert_eq!(b.m.mode(), Mode::Nominal);
}

#[test]
fn commands_are_acknowledged_and_duplicates_refused() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    assert!(b.send("ping").starts_with("ACK - PING seq="));
    assert!(b.send("7 PING").starts_with("ACK 7 PING"));
    assert_eq!(b.send("7 PING"), "NAK 7 PING duplicate\r\n");
    assert!(b.send("SENSE").contains("CSC1"));
    assert!(
        b.send("STATUS")
            .contains("sensors=temp+humidity,pressure,color,rail")
    );
    assert_eq!(b.send("RATE 0"), "NAK - RATE use 1 to 60 seconds\r\n");
    assert_eq!(b.send("RATE 5"), "ACK - RATE rate_ms=5000\r\n");
    assert_eq!(b.send("FLY"), "NAK - FLY unknown command; try HELP\r\n");
}

#[test]
fn lose_the_signal_store_then_forward() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("LOS");
    b.take_output();
    b.run(3_050);
    let quiet = b.take_output();
    assert!(
        !quiet.contains("CSC1") && !quiet.contains("BCN"),
        "nothing sent out of contact: {quiet}"
    );
    assert_eq!(b.m.stored(), 3);
    assert_eq!(b.send("PING"), "", "commands get no answer out of range");
    let pass = b.send("AOS");
    assert!(pass.starts_with("EVT AOS stored=3 dropped=0"));
    assert_eq!(pass.lines().filter(|l| l.starts_with("REC ")).count(), 3);
    assert!(
        !pass.contains("CSC1"),
        "stored readings never use the live prefix"
    );
    assert_eq!(b.m.stored(), 0);
}

#[test]
fn store_keeps_the_newest_64_and_counts_the_rest() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("LOS");
    b.run(70_050);
    let pass = b.send("AOS");
    assert!(pass.starts_with("EVT AOS stored=64 dropped=6"), "{pass}");
}

/// A serial buffer like the firmware's: all or nothing, emptied after each poll.
struct Link {
    cap: usize,
    tick: String,
    sent: String,
}

impl Write for Link {
    fn write_str(&mut self, s: &str) -> core::fmt::Result {
        if self.tick.len() + s.len() > self.cap {
            return Err(core::fmt::Error);
        }
        self.tick.push_str(s);
        Ok(())
    }
}

impl Link {
    /// The firmware sends the buffer in full; the receiver acknowledges the REC lines in it.
    fn flush(&mut self, m: &mut Mission, now: u32) {
        let text = std::mem::take(&mut self.tick);
        let mut reply = String::new();
        acknowledge(m, now, &rec_seqs(&text), &mut reply);
        self.sent.push_str(&text);
    }
}

#[test]
fn a_full_store_drains_through_a_small_buffer_without_losing_a_reading() {
    // Review finding: with the real USB buffer, AOS announced 64 stored readings, only 47
    // whole REC lines got out, and the store was cleared anyway. Now readings go out in
    // batches, each only retired once its whole line was taken.
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("LOS");
    b.run(70_050);
    assert_eq!(b.m.stored(), 64);
    let mut link = Link {
        cap: 2048,
        tick: String::new(),
        sent: String::new(),
    };
    let rail = b.rail;
    for byte in b"AOS\n" {
        b.m.receive(*byte, b.now, &mut || reading(rail), &mut || rail, &mut link);
    }
    link.flush(&mut b.m, b.now);
    for _ in 0..40 {
        b.now += 10;
        b.m.poll(b.now, b.jumper, &mut || reading(rail), &mut link);
        link.flush(&mut b.m, b.now);
    }
    assert!(
        link.sent.contains("EVT AOS stored=64 dropped=6"),
        "{}",
        link.sent
    );
    let seqs: Vec<u32> = link
        .sent
        .lines()
        .filter(|l| l.starts_with("REC "))
        .map(|l| {
            l["REC seq=".len()..]
                .split(' ')
                .next()
                .unwrap()
                .parse()
                .unwrap()
        })
        .collect();
    assert_eq!(seqs.len(), 64, "every stored reading arrives: {seqs:?}");
    assert!(
        seqs.windows(2).all(|w| w[1] == w[0] + 1),
        "in order, none twice: {seqs:?}"
    );
    assert!(
        link.sent
            .lines()
            .all(|l| !l.starts_with("REC ") || l.contains("light_clear=")),
        "every REC line is whole"
    );
    assert_eq!(b.m.stored(), 0);
}

#[test]
fn a_reading_is_retired_only_when_its_whole_line_was_taken() {
    // A link with room for about two REC lines per poll: the rest wait, nothing is lost.
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("LOS");
    b.run(20_050);
    let stored = b.m.stored();
    assert!(stored > 10);
    b.m.in_contact = true;
    let mut link = Link {
        cap: 200,
        tick: String::new(),
        sent: String::new(),
    };
    for _ in 0..100 {
        b.m.send_stored(b.now, &mut WholeLines::new(&mut link));
        link.flush(&mut b.m, b.now);
    }
    let recs = link.sent.lines().filter(|l| l.starts_with("REC ")).count();
    assert_eq!(recs, stored);
    assert_eq!(b.m.stored(), 0);
    assert!(link.sent.ends_with("\r\n") && !link.sent.contains("REC seq=REC"));
}

#[test]
fn stored_readings_wait_while_no_terminal_is_open() {
    // Review finding: with automatic passes and USB closed, all 10 stored readings were
    // retired on contact and the firmware then dropped the text. They now stay stored
    // until a send really goes out, and arrive once the terminal opens.
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    assert!(b.send("ORBIT 10 12").contains("contact_s=10 gap_s=12"));
    b.run(10_100);
    assert!(!b.m.in_contact());
    let rail = b.rail;
    let mut dropped = String::new();
    for _ in 0..1_200 {
        // 12 s out of contact, then contact again, with no terminal: output is discarded.
        b.now += 10;
        b.m.poll(b.now, b.jumper, &mut || reading(rail), &mut dropped);
        b.m.undelivered();
    }
    assert!(b.m.in_contact());
    let waiting = b.m.stored();
    assert!(waiting >= 10, "{waiting}");
    assert!(dropped.contains("REC "), "it did try to send them");
    b.take_output();
    b.run(500); // the terminal opens: delivered from here on
    let recs = b.out.lines().filter(|l| l.starts_with("REC ")).count();
    assert_eq!(
        recs, waiting,
        "each stored reading once, after the terminal opened"
    );
    assert_eq!(b.m.stored(), 0);
}

#[test]
fn a_slow_link_resumes_mid_line_and_never_doubles_a_record() {
    // Review finding: USB sent part of a batch, timed out, and the retry started the batch
    // again, so one serial line held two REC prefixes and the whole batch was retired.
    // SerialOut keeps the unsent bytes and the next send resumes from that byte.
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("LOS");
    b.run(70_050);
    assert_eq!(b.m.stored(), 64);
    let rail = b.rail;
    let mut out: SerialOut<4096> = SerialOut::new();
    let mut host = Vec::new();
    let mut acked = 0;
    for byte in b"AOS\n" {
        b.m.receive(*byte, b.now, &mut || reading(rail), &mut || rail, &mut out);
    }
    for _ in 0..400 {
        // The link takes only 100 bytes per poll, as when a USB send times out part-way.
        let n = out.pending().len().min(100);
        host.extend_from_slice(&out.pending()[..n]);
        out.sent(n);
        // The receiver acknowledges each REC line once it has all of it.
        let whole = host.iter().rposition(|&c| c == b'\n').map_or(0, |i| i + 1);
        let fresh = rec_seqs(core::str::from_utf8(&host[acked..whole]).unwrap());
        acked = whole;
        acknowledge(&mut b.m, b.now, &fresh, &mut out);
        b.now += 10;
        b.m.poll(b.now, b.jumper, &mut || reading(rail), &mut out);
    }
    let text = String::from_utf8(host).unwrap();
    assert!(
        text.lines().all(|l| l.matches("REC ").count() <= 1),
        "a line with two records"
    );
    let seqs: Vec<u32> = text
        .lines()
        .filter(|l| l.starts_with("REC "))
        .map(|l| {
            l["REC seq=".len()..]
                .split(' ')
                .next()
                .unwrap()
                .parse()
                .unwrap()
        })
        .collect();
    assert_eq!(seqs.len(), 64, "{seqs:?}");
    assert!(seqs.windows(2).all(|w| w[1] == w[0] + 1), "{seqs:?}");
    assert_eq!(b.m.stored(), 0);
}

#[test]
fn stored_readings_stay_until_the_receiver_acknowledges_them() {
    // Review finding: the firmware retired stored readings once their text was copied to
    // USB, so a link that dropped the last packet lost them. Only RECACK retires one now.
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.acks = false;
    b.send("LOS");
    b.run(3_050);
    assert_eq!(b.m.stored(), 3);
    let pass = b.send("AOS");
    let seqs = rec_seqs(&pass);
    assert_eq!(seqs.len(), 3);
    assert_eq!(b.m.stored(), 3, "sent is not received");
    b.take_output();
    b.run(9_000);
    assert!(rec_seqs(&b.out).is_empty(), "waits for the acknowledgments");
    b.run(1_100);
    assert_eq!(rec_seqs(&b.out), seqs, "sent again once the wait is over");
    // Out of order, or a record that isn't next, retires nothing.
    assert!(
        b.send(&format!("RECACK {}", seqs[1]))
            .contains("expected seq=")
    );
    assert!(b.send("RECACK x").starts_with("NAK - RECACK"));
    assert_eq!(b.m.stored(), 3);
    assert!(b.send(&format!("RECACK {}", seqs[0])).contains("stored=2"));
    assert!(
        b.send(&format!("RECACK {}", seqs[0])).contains("stored=2"),
        "a repeated acknowledgment changes nothing"
    );
    b.send(&format!("RECACK {}", seqs[1]));
    b.send(&format!("RECACK {}", seqs[2]));
    assert_eq!(b.m.stored(), 0);
}

/// Store readings, start a pass, and send its output over 64-byte USB packets. `pad` bytes
/// of earlier output come first, to choose how the last packet falls. The link drops before
/// the receiver gets the last packet; the terminal reopens, and the receiver acknowledges
/// what it reads. Returns the readings stored before the drop, at the drop, and every REC
/// seq the receiver kept.
fn drop_the_last_packet(pad: impl Fn(usize) -> usize) -> (usize, usize, Vec<u32>, bool) {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("LOS");
    b.run(5_050);
    let before = b.m.stored();
    let rail = b.rail;
    let mut pass = String::new();
    for byte in b"AOS\n" {
        b.m.receive(*byte, b.now, &mut || reading(rail), &mut || rail, &mut pass);
    }
    let mut out: SerialOut<4096> = SerialOut::new();
    let n = pad(pass.len());
    out.write_str(&format!("#{}\r\n", "-".repeat(n - 3)))
        .unwrap();
    out.write_str(&pass).unwrap();
    let total = out.pending().len();
    let last = if total.is_multiple_of(64) {
        64
    } else {
        total % 64
    };
    // Every packet but the last reaches the receiver. A full last packet is held by the
    // computer until the empty packet that ends the transfer, which never comes.
    let host = out.pending()[..total - last].to_vec();
    let mut kept = rec_seqs(core::str::from_utf8(&host).unwrap());
    // Only REC lines it has in full count; the cut-off one is ignored.
    if host.last() != Some(&b'\n') {
        kept.pop();
    }
    // The terminal closes: the firmware drops the output and says so.
    out.clear();
    b.m.undelivered();
    let at_drop = b.m.stored();
    // It reopens. Whatever arrives now, the receiver keeps and acknowledges each REC line.
    b.take_output();
    b.run(200);
    kept.extend(rec_seqs(&b.out));
    kept.sort_unstable();
    kept.dedup();
    (before, at_drop, kept, total.is_multiple_of(64))
}

#[test]
fn a_link_that_drops_during_a_short_final_packet_loses_nothing() {
    let (before, at_drop, kept, full) = drop_the_last_packet(|len| 64 - len % 64 + 64 + 20);
    assert!(!full, "the last packet is short");
    assert_eq!(at_drop, before, "nothing retired by the drop");
    assert_eq!(kept.len(), before, "every stored reading arrives: {kept:?}");
}

#[test]
fn a_link_that_drops_during_a_full_final_packet_loses_nothing() {
    let (before, at_drop, kept, full) = drop_the_last_packet(|len| 64 - len % 64 + 64);
    assert!(full, "the last packet is a full 64 bytes");
    assert_eq!(at_drop, before, "nothing retired by the drop");
    assert_eq!(kept.len(), before, "every stored reading arrives: {kept:?}");
}

#[test]
fn a_partial_command_cannot_cross_a_deployment_boundary() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.feed(b"RA");
    b.jumper = true;
    b.run(100);
    b.deploy();
    assert!(b.send("TE 60").starts_with("NAK - TE "));
    assert!(b.send("STATUS").contains("rate_ms=1000 "));
    assert!(b.send("RATE 5").starts_with("ACK - RATE rate_ms=5000"));
}

#[test]
fn partial_commands_never_cross_a_usb_or_orbit_gap() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.feed(b"RA");
    b.m.undelivered();
    assert!(b.send("TE 60").starts_with("NAK - TE "));
    b.feed(&[b'X'; LINE + 1]);
    b.m.undelivered();
    assert!(b.send("PING").starts_with("ACK - PING "));
    for start_in_contact in [true, false] {
        b.send("ORBIT 10 10");
        if start_in_contact {
            b.feed(b"RA");
        }
        b.run(10_010);
        assert!(!b.m.in_contact());
        if !start_in_contact {
            b.feed(b"RA");
        }
        b.run(10_010);
        assert!(b.m.in_contact());
        assert!(b.send("TE 60").starts_with("NAK - TE "));
        assert!(b.send("STATUS").contains("rate_ms=1000 "));
    }
    b.feed(b"RA");
    assert!(b.send("TE 5").starts_with("ACK - RATE rate_ms=5000"));
}

#[test]
fn every_usb_queue_boundary_preserves_complete_telemetry_and_status() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    for status in [false, true] {
        let mut expected = String::new();
        if status {
            b.m.status(Some(71), b.now, &mut expected);
        } else {
            b.m.send_live(&reading(3300), &mut expected);
        }
        assert!(expected.ends_with("\r\n"));
        for room in 0..=expected.len() {
            let mut queue = SerialOut::<OUTPUT_LINE>::new();
            let prefix = "x".repeat(OUTPUT_LINE - room);
            queue.write_str(&prefix).unwrap();
            let mut lines = WholeLines::new(&mut queue);
            if status {
                b.m.status(Some(71), b.now, &mut lines);
            } else {
                b.m.send_live(&reading(3300), &mut lines);
            }
            let tail = queue.pending().strip_prefix(prefix.as_bytes()).unwrap();
            if room == expected.len() {
                assert_eq!(tail, expected.as_bytes());
            } else {
                assert!(tail.is_empty(), "partial line with {room} bytes free");
            }
        }
    }
}

#[test]
fn an_oversized_output_line_does_not_spill_into_the_next_reply() {
    let mut host = String::new();
    let mut lines = WholeLines::new(&mut host);
    lines.write_str(&"a".repeat(OUTPUT_LINE - 2)).unwrap();
    lines.write_str("\r\n").unwrap();
    lines.write_str(&"b".repeat(OUTPUT_LINE - 1)).unwrap();
    assert!(lines.write_str("\r\n").is_err());
    lines.write_str("ACK 7 PING\r\n").unwrap();
    assert_eq!(
        host,
        format!("{}\r\nACK 7 PING\r\n", "a".repeat(OUTPUT_LINE - 2))
    );
}

#[test]
fn a_backlogged_usb_queue_keeps_only_whole_live_readings_and_replies() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    let mut link = SerialOut::<4096>::new();
    for _ in 0..30 {
        b.now += 1000;
        b.m.poll(b.now, false, &mut || reading(3300), &mut link);
    }
    let backlog = core::str::from_utf8(link.pending()).unwrap();
    let live: Vec<_> = backlog
        .lines()
        .filter(|row| row.starts_with("CSC1 "))
        .collect();
    assert!(!live.is_empty() && live.len() < 30);
    assert!(live.iter().all(|row| row.ends_with("light_b=70")));
    assert!(backlog.ends_with("\r\n"));
    let len = link.pending().len();
    for byte in b"7 STATUS\n" {
        b.m.receive(*byte, b.now, &mut || reading(3300), &mut || 3300, &mut link);
    }
    assert_eq!(link.pending().len(), len);
    link.sent(len);
    b.now += 1000;
    b.m.poll(b.now, false, &mut || reading(3300), &mut link);
    let resumed = core::str::from_utf8(link.pending()).unwrap();
    assert!(resumed.starts_with("CSC1 "));
    assert!(resumed.ends_with("light_b=70\r\n"));
}

#[test]
fn serial_out_keeps_the_unsent_tail_in_order() {
    let mut out: SerialOut<16> = SerialOut::new();
    out.write_str("REC 1\r\n").unwrap();
    out.write_str("REC 2\r\n").unwrap();
    assert!(
        out.write_str("too long for the rest").is_err(),
        "refused whole"
    );
    out.sent(4);
    assert_eq!(out.pending(), b"1\r\nREC 2\r\n");
    out.write_str("x").unwrap();
    assert_eq!(out.pending(), b"1\r\nREC 2\r\nx");
    out.clear();
    assert!(out.is_empty());
}

#[test]
fn automatic_orbit_passes() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    assert!(b.send("ORBIT 10 10").contains("contact_s=10 gap_s=10"));
    b.run(10_100);
    assert!(!b.m.in_contact());
    b.run(10_000);
    assert!(b.m.in_contact());
    assert!(b.take_output().contains("EVT AOS stored="));
    assert!(b.send("ORBIT 5 10").contains("NAK"));
}

#[test]
fn safe_mode_by_command_and_on_a_low_rail() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    assert!(b.send("SAFE").contains("EVT mode=SAFE reason=command"));
    assert_eq!(b.send("RATE 5"), "NAK - RATE safe mode keeps 10 s\r\n");
    b.rail = 2900;
    assert_eq!(b.send("NOMINAL"), "NAK - NOMINAL rail still low\r\n");
    b.rail = 3300;
    assert!(
        b.send("NOMINAL")
            .contains("EVT mode=NOMINAL reason=command")
    );
    b.rail = 2900;
    b.run(1_100);
    assert!(b.take_output().contains("EVT mode=SAFE reason=rail_low"));
    // A reading below 1.7 V is a bad measurement, not a dead rail.
    b.send("NOMINAL");
    b.rail = 3300;
    b.send("NOMINAL");
    b.rail = 900;
    b.run(11_000);
    let out = b.take_output();
    assert!(
        out.contains("rail reading looks wrong") && !out.contains("rail_low"),
        "{out}"
    );
}

#[test]
fn light_calibration_in_fixed_point() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    assert!(b.send("CAL abc").contains("NAK"), "needs a number");
    b.send("SENSE");
    assert_eq!(
        b.send("CAL 250"),
        "ACK - CAL lux_per_count=1.25000\r\n# bench: copy that number into LUX_PER_COUNT_E5 to keep it after a reset\r\n"
    );
    assert!(b.send("SENSE").contains("light_lux=250 light_clear=200"));
    assert!(b.send("CAL 12.5").contains("lux_per_count=0.06250"));
    assert!(b.send("CAL 0").contains("light_lux=off"));
    assert!(!b.send("SENSE").contains("light_lux"));
    assert!(b.send("CAL -3").contains("NAK"));
}

#[test]
fn huge_calibration_is_refused_not_overflowed() {
    // A typo like an extra row of zeros used to overflow the fixed-point maths.
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("SENSE");
    assert!(
        b.send("CAL 200000000000000.999")
            .contains("NAK - CAL use a reference")
    );
    assert!(b.send("CAL 99999999999999999999").contains("NAK"));
    assert!(
        b.send("CAL 200000")
            .contains("ACK - CAL lux_per_count=1000.00000")
    );
    assert!(b.send("SENSE").contains("light_lux=200000 light_clear=200"));
    assert!(b.send("CAL 200000.001").contains("NAK"));
}

#[test]
fn refitting_the_jumper_resets_to_pre_launch() {
    // CDS Rev 14.1 §2.3.2.4: toggling the deployment switch resets the timers.
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    b.send("LOS");
    b.run(2_050);
    assert_eq!(b.m.stored(), 2);
    b.jumper = true;
    b.run(100);
    assert_eq!(b.m.mode(), Mode::Inhibited);
    b.jumper = false;
    b.run(100);
    assert_eq!(b.m.mode(), Mode::Deploying);
    assert_eq!(b.m.stored(), 0);
    assert!(b.m.in_contact());
    b.run(29_000);
    assert_eq!(
        b.m.mode(),
        Mode::Deploying,
        "the deploy timer started again from zero"
    );
}

#[test]
fn jumper_bounce_is_ignored() {
    let mut b = Bench::new(Timing::Bench, true);
    for _ in 0..5 {
        b.jumper = false;
        b.run(20);
        b.jumper = true;
        b.run(20);
    }
    assert_eq!(b.m.mode(), Mode::Inhibited);
}

#[test]
fn long_lines_are_refused_whole() {
    let mut b = Bench::new(Timing::Bench, false);
    b.deploy();
    assert_eq!(b.send(&"X".repeat(100)), "NAK - LINE too long\r\n");
    assert!(b.send("PING").starts_with("ACK"));
}

#[test]
fn status_light_follows_the_mission() {
    let mut b = Bench::new(Timing::Bench, true);
    assert_eq!(b.m.light(0), Rgb::default(), "off while inhibited");
    b.jumper = false;
    b.run(100);
    assert!(
        b.m.light(1000).b && !b.m.light(1500).b,
        "blue blinks while deploying"
    );
    b.run(31_000);
    b.run(990);
    b.run(10);
    assert!(b.m.light(b.now).g, "green blink for a reading sent");
}

#[test]
fn clock_wraparound_does_not_stall_the_mission() {
    let mut out = String::new();
    let start = u32::MAX - 5_000;
    let mut m = Mission::boot(
        config(Timing::Bench),
        all_sensors(),
        ResetCause::PowerOn,
        start,
        false,
        &mut out,
    );
    let mut now = start;
    for _ in 0..3_200 {
        now = now.wrapping_add(10);
        m.poll(now, false, &mut || reading(3300), &mut out);
    }
    assert_eq!(m.mode(), Mode::Nominal);
}

#[test]
fn watchdog_reset_is_reported_at_boot_and_in_status() {
    let mut b = Bench::after(ResetCause::Watchdog, Timing::Bench, false);
    assert!(b.out.contains("# bench: reset=watchdog\r\n"), "{}", b.out);
    assert!(b.out.contains("hardware restarted it"), "{}", b.out);
    b.run(31_000);
    let status = b.send("STATUS");
    assert!(status.contains(" reset=watchdog "), "{status}");
}

#[test]
fn power_on_reset_is_quiet() {
    let mut out = String::new();
    Mission::boot(
        config(Timing::Bench),
        all_sensors(),
        ResetCause::PowerOn,
        0,
        false,
        &mut out,
    );
    assert!(out.contains("# bench: reset=power_on\r\n"));
    assert!(!out.contains("hardware restarted it"));
}

#[test]
fn delayed_ack_after_redeployment_does_not_revive_a_batch() {
    for count in [63, 64] {
        let mut b = Bench::new(Timing::Bench, false);
        b.deploy();
        b.acks = false;
        b.send("LOS");
        b.run(count * 1000);
        assert_eq!(b.m.stored(), count as usize);
        let first = rec_seqs(&b.send("AOS"))[0];
        b.jumper = true;
        b.run(100);
        b.deploy();
        b.send(&format!("RECACK {first}"));
        b.run(100);
        assert_eq!(b.m.stored(), 0);
        assert!(rec_seqs(&b.take_output()).is_empty());
    }
}
