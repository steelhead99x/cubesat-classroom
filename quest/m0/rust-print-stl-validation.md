# [S] Validate binary STL records in Rust

## Goal

Use Rust for binary STL decoding and facet validation before checking the rebuilt surface.

### How to check

- [ ] Valid print fixtures compare successfully.
- [ ] Truncated and oversized records fail, as do changed attributes and invalid normals.
- [ ] The surface and slicer checks still use the existing tolerances.
