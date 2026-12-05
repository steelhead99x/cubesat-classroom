//! The Keep the Lights On power, contact, and camera simulation.

use bevy_ecs::{prelude::*, schedule::ExecutorKind};
use std::cell::RefCell;

const ORBIT_S: f64 = 45.0;
const BATTERY_WH: f64 = 20.0;
const SOLAR_WATTS: f64 = 2.4;
const COMPUTER_WATTS: f64 = 0.55;
const SAFE_FRACTION: f64 = 0.2;
const BEACON: usize = 0;
const RADIO: usize = 1;
const CAMERA: usize = 2;
const LOAD_WATTS: [f64; 3] = [0.25, 3.0, 1.6];

#[derive(Resource)]
struct Level {
    orbits: f64,
    eclipse: f64,
    contacts: u32,
    photos: u32,
    beacon_required: bool,
    contact_s: f64,
    windows: Vec<(f64, f64)>,
}

#[derive(Resource)]
struct Power {
    time: f64,
    phase: f64,
    orbit: f64,
    battery: f64,
    minimum: f64,
    safe: bool,
    sunlit: bool,
    loads: [bool; 3],
    radio_time: f64,
    camera_time: f64,
    beacon_time: f64,
    contacts: u32,
    photos: u32,
    window: Option<usize>,
    radio_window: Option<usize>,
    contact_done: bool,
    ended: bool,
    stars: u8,
}

#[derive(Resource)]
struct Frame(f64);

fn advance(mut power: ResMut<Power>, level: Res<Level>, frame: Res<Frame>) {
    if power.ended {
        return;
    }
    let dt = frame.0;
    let duration = level.orbits * ORBIT_S;
    power.time = (power.time + dt).min(duration);
    let elapsed_orbits = power.time / ORBIT_S;
    power.phase = elapsed_orbits % 1.0;
    power.orbit = (elapsed_orbits.floor() + 1.0).min(level.orbits);
    power.sunlit = power.phase < 1.0 - level.eclipse;
    power.window = level.windows.iter().position(|&(centre, width)| {
        let delta = (power.phase - centre).abs();
        delta.min(1.0 - delta) <= width / 2.0
    });
    let mut use_watts = COMPUTER_WATTS;
    if !power.safe {
        for (on, watts) in power.loads.into_iter().zip(LOAD_WATTS) {
            if on {
                use_watts += watts;
            }
        }
    }
    let solar = if power.sunlit { SOLAR_WATTS } else { 0.0 };
    let scale = (90.0 * 60.0) / ORBIT_S;
    power.battery =
        (power.battery + (solar - use_watts) * dt / 3600.0 * scale).clamp(0.0, BATTERY_WH);
    let fraction = power.battery / BATTERY_WH;
    power.minimum = power.minimum.min(fraction);
    if power.battery <= 0.0 {
        power.ended = true;
        return;
    }
    if fraction < SAFE_FRACTION && !power.safe {
        power.safe = true;
        power.loads = [false; 3];
        power.radio_time = 0.0;
        power.camera_time = 0.0;
        power.radio_window = None;
        power.contact_done = false;
    }
    if !power.safe && power.loads[BEACON] {
        power.beacon_time += dt;
    }
    if let Some(window) = power.window {
        if !power.safe && power.loads[RADIO] {
            if power.contact_done || power.radio_window != Some(window) {
                power.radio_window = Some(window);
                power.contact_done = false;
                power.radio_time = 0.0;
            }
            power.radio_time += dt;
            if power.radio_time >= level.contact_s {
                power.contacts += 1;
                power.radio_time = 0.0;
                power.loads[RADIO] = false;
                power.contact_done = true;
            }
        }
    } else {
        power.radio_time = 0.0;
        if !power.contact_done {
            power.radio_window = None;
        }
    }
    if !power.safe && power.loads[CAMERA] && power.sunlit {
        power.camera_time += dt;
        if power.camera_time >= 2.0 {
            power.photos += 1;
            power.camera_time = 0.0;
            power.loads[CAMERA] = false;
        }
    } else if !power.sunlit && power.loads[CAMERA] {
        power.camera_time = 0.0;
    }
    if power.time >= duration {
        power.ended = true;
        if (!level.beacon_required || power.beacon_time >= duration * 0.8)
            && power.contacts >= level.contacts
            && power.photos >= level.photos
            && power.minimum >= SAFE_FRACTION - 1e-9
        {
            let margin = power.minimum - SAFE_FRACTION;
            power.stars = if margin >= 0.15 {
                3
            } else if margin >= 0.08 {
                2
            } else {
                1
            };
        }
    }
}

thread_local! {
    static ENGINE: RefCell<(World, Schedule)> = RefCell::new({
        let mut schedule = Schedule::default();
        schedule.set_executor_kind(ExecutorKind::SingleThreaded);
        schedule.add_systems(advance);
        (World::new(), schedule)
    });
}

#[unsafe(no_mangle)]
extern "C" fn power_start(
    orbits: f64,
    eclipse: f64,
    contacts: u32,
    photos: u32,
    beacon_required: u32,
    contact_s: f64,
) {
    ENGINE.with_borrow_mut(|(world, _)| {
        world.insert_resource(Level {
            orbits,
            eclipse,
            contacts,
            photos,
            beacon_required: beacon_required != 0,
            contact_s,
            windows: Vec::new(),
        });
        world.insert_resource(Power {
            time: 0.0,
            phase: 0.0,
            orbit: 1.0,
            battery: BATTERY_WH * 0.4,
            minimum: 0.4,
            safe: false,
            sunlit: true,
            loads: [true, false, false],
            radio_time: 0.0,
            camera_time: 0.0,
            beacon_time: 0.0,
            contacts: 0,
            photos: 0,
            window: None,
            radio_window: None,
            contact_done: false,
            ended: false,
            stars: 0,
        });
        world.insert_resource(Frame(0.0));
    });
}

#[unsafe(no_mangle)]
extern "C" fn power_window(phase: f64, width: f64) {
    ENGINE.with_borrow_mut(|(world, _)| world.resource_mut::<Level>().windows.push((phase, width)));
}

#[unsafe(no_mangle)]
extern "C" fn power_tick(dt: f64) {
    ENGINE.with_borrow_mut(|(world, schedule)| {
        world.resource_mut::<Frame>().0 = dt;
        schedule.run(world);
    });
}

#[unsafe(no_mangle)]
extern "C" fn power_load(id: usize, on: u32) {
    ENGINE.with_borrow_mut(|(world, _)| {
        let mut game = world.resource_mut::<Power>();
        if id >= game.loads.len() || game.ended || game.safe {
            return;
        }
        game.loads[id] = on != 0;
        if on == 0 {
            match id {
                RADIO => game.radio_time = 0.0,
                CAMERA => game.camera_time = 0.0,
                _ => {}
            }
        }
    });
}

#[unsafe(no_mangle)]
extern "C" fn power_recover() {
    ENGINE.with_borrow_mut(|(world, _)| {
        let mut game = world.resource_mut::<Power>();
        if !game.ended && game.safe && game.battery / BATTERY_WH >= SAFE_FRACTION + 0.05 {
            game.safe = false;
            game.loads = [true, false, false];
        }
    });
}

#[unsafe(no_mangle)]
extern "C" fn power_read(field: u32) -> f64 {
    ENGINE.with_borrow(|(world, _)| {
        let game = world.resource::<Power>();
        match field {
            0 => game.time,
            1 => game.phase,
            2 => game.orbit,
            3 => game.battery,
            4 => game.minimum,
            5 => f64::from(game.safe),
            6 => f64::from(game.sunlit),
            7..=9 => f64::from(game.loads[(field - 7) as usize]),
            10 => game.radio_time,
            11 => game.camera_time,
            12 => game.beacon_time,
            13 => f64::from(game.contacts),
            14 => f64::from(game.photos),
            15 => f64::from(game.window.is_some()),
            16 => f64::from(game.ended),
            17 => f64::from(game.stars),
            _ => f64::NAN,
        }
    })
}
