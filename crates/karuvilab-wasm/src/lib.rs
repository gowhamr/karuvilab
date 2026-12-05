//! KaruviLab WebAssembly Bindings
//!
//! Exposes `karuvilab-core` algorithms to the browser via WebAssembly (`wasm-bindgen`).
//! This crate produces a lightweight `.wasm` module callable from Web Workers or the main thread.

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn get_core_version() -> String {
    karuvilab_core::VERSION.to_string()
}

#[wasm_bindgen]
pub fn normalize_text(input: &str) -> String {
    karuvilab_core::text::normalize_line_endings(input)
}

#[wasm_bindgen]
pub fn sort_lines_az(input: &str) -> String {
    karuvilab_core::text::sort_lines_az(input)
}

#[wasm_bindgen]
pub fn sort_lines_za(input: &str) -> String {
    karuvilab_core::text::sort_lines_za(input)
}

#[wasm_bindgen]
pub fn sort_lines_by_length(input: &str) -> String {
    karuvilab_core::text::sort_lines_by_length(input)
}

#[wasm_bindgen]
pub fn reverse_lines(input: &str) -> String {
    karuvilab_core::text::reverse_lines(input)
}

#[wasm_bindgen]
pub fn trim_lines(input: &str) -> String {
    karuvilab_core::text::trim_lines(input)
}

/// Deduplicate lines. Returns JSON string representing `DedupeResult`: `{ text: string, removedCount: number }`.
#[wasm_bindgen]
pub fn dedupe_lines(input: &str) -> String {
    let result = karuvilab_core::text::dedupe_lines(input);
    serde_json::to_string(&result).unwrap_or_else(|_| "{\"text\":\"\",\"removedCount\":0}".to_string())
}

/// Calculate line statistics. Returns JSON string representing `LineStats`: `{ total: number, unique: number, duplicates: number }`.
#[wasm_bindgen]
pub fn get_line_stats(input: &str) -> String {
    let result = karuvilab_core::text::get_line_stats(input);
    serde_json::to_string(&result).unwrap_or_else(|_| "{\"total\":0,\"unique\":0,\"duplicates\":0}".to_string())
}

/// Line-by-line diff using LCS. Returns JSON string representing `DiffLine[]`.
#[wasm_bindgen]
pub fn compute_line_diff(text_a: &str, text_b: &str, ignore_ws: bool) -> String {
    let result = karuvilab_core::diff::compute_line_diff(text_a, text_b, ignore_ws);
    serde_json::to_string(&result).unwrap_or_else(|_| "[]".to_string())
}

/// Character-level diff using LCS. Returns JSON string representing `CharDiffResult`.
#[wasm_bindgen]
pub fn compute_char_diff(a: &str, b: &str) -> String {
    let result = karuvilab_core::diff::compute_char_diff(a, b);
    serde_json::to_string(&result).unwrap_or_else(|_| "{\"a\":[],\"b\":[]}".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_wasm_version() {
        assert_eq!(get_core_version(), "0.1.0");
    }

    #[test]
    fn test_wasm_sort_and_dedupe() {
        let input = "banana\napple\nbanana";
        assert_eq!(sort_lines_az(input), "apple\nbanana\nbanana");
        let deduped = dedupe_lines(input);
        assert!(deduped.contains("\"removedCount\":1"));
    }

    #[test]
    fn test_wasm_diff() {
        let diff_json = compute_line_diff("hello", "world", false);
        assert!(diff_json.contains("\"removed\""));
        assert!(diff_json.contains("\"added\""));
    }
}
