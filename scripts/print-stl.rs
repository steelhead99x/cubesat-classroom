//! Validate binary STL records and emit packed vertex coordinates for the surface checker.
use std::io::{self, Read, Write};

const HEADER_LEN: usize = 84;
const FACET_LEN: usize = 50;
const NORMAL_TOL: f64 = 1e-6;

fn vector(bytes: &[u8]) -> [f64; 3] {
    std::array::from_fn(|axis| {
        let start = 4 * axis;
        f32::from_le_bytes(
            bytes[start..start + 4]
                .try_into()
                .expect("coordinate bytes"),
        ) as f64
    })
}

fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a.into_iter().zip(b).map(|(x, y)| x * y).sum()
}

fn validate(data: &[u8]) -> Result<&[u8], &'static str> {
    let count = u32::from_le_bytes(
        data.get(80..HEADER_LEN)
            .ok_or("invalid binary STL length")?
            .try_into()
            .expect("facet count bytes"),
    ) as usize;
    let facets = &data[HEADER_LEN..];
    if count.checked_mul(FACET_LEN) != Some(facets.len()) {
        return Err("invalid binary STL length");
    }
    for facet in facets.chunks_exact(FACET_LEN) {
        if facet[48..50] != [0, 0] {
            return Err("nonzero STL facet attributes");
        }
        let normal = vector(facet);
        let length = dot(normal, normal).sqrt();
        if !length.is_finite() || (length - 1.0).abs() > NORMAL_TOL {
            return Err("invalid STL facet normal");
        }
        let a = vector(&facet[12..24]);
        let b = vector(&facet[24..36]);
        let c = vector(&facet[36..48]);
        let u: [f64; 3] = std::array::from_fn(|i| b[i] - a[i]);
        let v: [f64; 3] = std::array::from_fn(|i| c[i] - a[i]);
        let cross = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
        ];
        let alignment = dot(normal, cross);
        if !alignment.is_finite() || alignment < (1.0 - NORMAL_TOL) * dot(cross, cross).sqrt() {
            return Err("STL facet normal disagrees with winding");
        }
    }
    Ok(facets)
}

fn run() -> Result<(), Box<dyn std::error::Error>> {
    let mut data = Vec::new();
    io::stdin().lock().read_to_end(&mut data)?;
    let facets = validate(&data)?;
    let mut output = io::BufWriter::new(io::stdout().lock());
    for facet in facets.chunks_exact(FACET_LEN) {
        output.write_all(&facet[12..48])?;
    }
    output.flush()?;
    Ok(())
}

fn main() -> std::process::ExitCode {
    match run() {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            std::process::ExitCode::FAILURE
        }
    }
}
