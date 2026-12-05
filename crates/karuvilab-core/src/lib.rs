//! KaruviLab Core — Portable algorithms and domain logic
//!
//! This crate contains platform-independent algorithms that can be used from:
//! - Tauri desktop commands (native)
//! - WASM bindings (browser)
//! - CLI tools
//!
//! It must NOT depend on Tauri, window systems, or any platform-specific APIs.

pub mod text;
pub mod diff;

/// Library version, matching Cargo.toml
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
