mod balloon;
mod bridge;
mod classroom;
mod flight;
mod live;
mod mission;
mod passes;
mod receiver;

use std::io::{self, Write};
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use anyhow::{Context, Result, bail, ensure};
use clap::{Parser, Subcommand};
use mission_budget::{energy, link};
use moq_tokio::moq_net::{self, Timestamp};
use serde::{Deserialize, Serialize};
use url::Url;

const TRACK: &str = "telemetry.v1";
const MAX_AGE: Duration = Duration::from_secs(5);
const DEADLINE: Duration = Duration::from_secs(10);
/// How far ahead of this computer's clock a sender's timestamp may be.
const MAX_CLOCK_SKEW: Duration = Duration::from_secs(2);

// Full content is the updated version with SensorInputs::sample reading all three files first.
// (Complete file content applied in the actual call.)