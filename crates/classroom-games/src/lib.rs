//! Rust game rules run by the Bevy ECS scheduler.

#![cfg(target_arch = "wasm32")]

use bevy_ecs::prelude::*;
mod power;

const ANGLE_LIMIT: f64 = 8.0;
const MOMENTUM_LIMIT: f64 = 0.0032;
const WHEEL_TORQUE: f64 = 0.00035;
const BODY_INERTIA: f64 = 0.0022;

#[derive(Resource)]
struct Pointing {
    duration: f64,
    disturbance: f64,
    period: f64,
    contact_start: f64,
    contact_end: f64,
    goal: f64,
    angle: f64,
    rate: f64,
    time: f64,
    momentum: f64,
    saturated: bool,
    in_contact: bool,
    held: f64,
    peak_angle: f64,
    ended: bool,
    stars: u8,
}

#[derive(Resource)]
struct Frame {
    command: f64,
    dt: f64,
}

fn advance_pointing(mut game: ResMut<Pointing>, frame: Res<Frame>) {
    if game.ended {
        return;
    }
    game.time = (game.time + frame.dt).min(game.duration);
    game.in_contact = game.time >= game.contact_start && game.time <= game.contact_end;

    let mut torque = frame.command * WHEEL_TORQUE;
    let next = game.momentum + torque * frame.dt;
    if next.abs() > MOMENTUM_LIMIT
        && (game.momentum == 0.0 || torque.signum() == game.momentum.signum())
    {
        torque = 0.0;
        game.saturated = true;
        game.momentum = next.signum() * MOMENTUM_LIMIT;
    } else {
        game.momentum = next.clamp(-MOMENTUM_LIMIT, MOMENTUM_LIMIT);
        game.saturated = game.momentum.abs() >= MOMENTUM_LIMIT * 0.98;
    }

    let disturbance = game.disturbance * (std::f64::consts::TAU * game.time / game.period).sin();
    let acceleration = ((disturbance - torque) / BODY_INERTIA).to_degrees();
    game.rate += acceleration * frame.dt;
    game.angle += game.rate * frame.dt;
    game.peak_angle = game.peak_angle.max(game.angle.abs());
    if game.in_contact && game.angle.abs() <= ANGLE_LIMIT {
        game.held += frame.dt;
    }

    if game.time >= game.duration {
        game.ended = true;
        if game.held + 1e-9 >= game.goal {
            let margin = game.held - game.goal;
            game.stars = if margin >= 8.0 || game.peak_angle <= ANGLE_LIMIT + 2.0 {
                3
            } else if margin >= 3.0 {
                2
            } else {
                1
            };
        }
    }
}

mod browser {
    use super::*;
    use std::cell::RefCell;

    thread_local! {
        static ENGINE: RefCell<(World, Schedule)> = RefCell::new({
            let mut schedule = Schedule::default();
            schedule.set_executor_kind(bevy_ecs::schedule::ExecutorKind::SingleThreaded);
            schedule.add_systems(advance_pointing);
            (World::new(), schedule)
        });
    }

    // Wasm exports use scalar values. Each page instantiates its own copy of the module.
    #[unsafe(no_mangle)]
    extern "C" fn pointing_start(
        duration: f64,
        disturbance: f64,
        period: f64,
        contact_start: f64,
        contact_end: f64,
        goal: f64,
        angle: f64,
        rate: f64,
    ) {
        ENGINE.with_borrow_mut(|(world, _)| {
            world.insert_resource(Pointing {
                duration,
                disturbance,
                period,
                contact_start,
                contact_end,
                goal,
                angle,
                rate,
                time: 0.0,
                momentum: 0.0,
                saturated: false,
                in_contact: false,
                held: 0.0,
                peak_angle: angle.abs(),
                ended: false,
                stars: 0,
            });
            world.insert_resource(Frame {
                command: 0.0,
                dt: 0.0,
            });
        });
    }

    #[unsafe(no_mangle)]
    extern "C" fn pointing_tick(command: f64, dt: f64) {
        ENGINE.with_borrow_mut(|(world, schedule)| {
            *world.resource_mut::<Frame>() = Frame { command, dt };
            schedule.run(world);
        });
    }

    #[unsafe(no_mangle)]
    extern "C" fn pointing_read(field: u32) -> f64 {
        ENGINE.with_borrow(|(world, _)| {
            let game = world.resource::<Pointing>();
            match field {
                0 => game.time,
                1 => game.angle,
                2 => game.rate,
                3 => game.momentum,
                4 => f64::from(game.saturated),
                5 => f64::from(game.in_contact),
                6 => game.held,
                7 => game.peak_angle,
                8 => f64::from(game.ended),
                9 => f64::from(game.stars),
                _ => f64::NAN,
            }
        })
    }
}
