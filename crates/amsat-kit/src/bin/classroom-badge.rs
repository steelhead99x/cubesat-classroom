use amsat_kit::{design::Design, geom::closed_solid, parts::branding};
use manifold_csg::CrossSection;
use std::{error::Error, path::PathBuf};

fn main() -> Result<(), Box<dyn Error>> {
    let path = PathBuf::from(
        std::env::args_os()
            .nth(1)
            .ok_or("missing output STL path")?,
    );
    let base = CrossSection::square(50.0, 40.0, true).extrude(1.8);
    let face = branding(&Design::default())?
        .extrude(0.62)
        .translate(0.0, 0.0, 1.78);
    closed_solid("CubeSat Classroom Case Badge", &base.union(&face))?
        .write_stl(&path, "CubeSat Classroom Case Badge")?;
    Ok(())
}
