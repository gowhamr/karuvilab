//! Text processing utilities
//!
//! Deterministic, pure-function text transformations that can be shared
//! across browser (via WASM) and native (via Tauri commands) targets.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LineStats {
    pub total: usize,
    pub unique: usize,
    pub duplicates: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DedupeResult {
    pub text: String,
    #[serde(rename = "removedCount")]
    pub removed_count: usize,
}

/// Normalize line endings to Unix-style LF.
pub fn normalize_line_endings(input: &str) -> String {
    input.replace("\r\n", "\n").replace('\r', "\n")
}

/// Count words in a text string.
pub fn count_words(input: &str) -> usize {
    input.split_whitespace().count()
}

/// Count characters, with option to include or exclude whitespace.
pub fn count_chars(input: &str, include_whitespace: bool) -> usize {
    if include_whitespace {
        input.chars().count()
    } else {
        input.chars().filter(|c| !c.is_whitespace()).count()
    }
}

/// Count the number of lines in a string.
pub fn count_lines(input: &str) -> usize {
    if input.is_empty() {
        0
    } else {
        input.lines().count()
    }
}

/// Sort non-empty lines alphabetically (A to Z).
pub fn sort_lines_az(input: &str) -> String {
    let mut lines: Vec<&str> = input.lines().filter(|l| !l.trim().is_empty()).collect();
    lines.sort_unstable();
    lines.join("\n")
}

/// Sort non-empty lines reverse-alphabetically (Z to A).
pub fn sort_lines_za(input: &str) -> String {
    let mut lines: Vec<&str> = input.lines().filter(|l| !l.trim().is_empty()).collect();
    lines.sort_unstable_by(|a, b| b.cmp(a));
    lines.join("\n")
}

/// Sort non-empty lines by string length in ascending order.
pub fn sort_lines_by_length(input: &str) -> String {
    let mut lines: Vec<&str> = input.lines().filter(|l| !l.trim().is_empty()).collect();
    lines.sort_by_key(|l| l.len());
    lines.join("\n")
}

/// Reverse the order of non-empty lines.
pub fn reverse_lines(input: &str) -> String {
    let mut lines: Vec<&str> = input.lines().filter(|l| !l.trim().is_empty()).collect();
    lines.reverse();
    lines.join("\n")
}

/// Trim whitespace from each line.
pub fn trim_lines(input: &str) -> String {
    let lines: Vec<&str> = input.lines().map(|l| l.trim()).collect();
    lines.join("\n")
}

/// Deduplicate lines while preserving the original order of first appearance.
pub fn dedupe_lines(input: &str) -> DedupeResult {
    use std::collections::HashSet;
    let lines: Vec<&str> = input.lines().filter(|l| !l.trim().is_empty()).collect();
    let initial_count = lines.len();

    let mut seen = HashSet::new();
    let mut deduped = Vec::with_capacity(initial_count);

    for line in lines {
        if seen.insert(line) {
            deduped.push(line);
        }
    }

    let removed_count = initial_count - deduped.len();
    DedupeResult {
        text: deduped.join("\n"),
        removed_count,
    }
}

/// Calculate line statistics (total, unique, duplicate count) for non-empty lines.
pub fn get_line_stats(input: &str) -> LineStats {
    use std::collections::HashSet;
    let lines: Vec<&str> = input.lines().filter(|l| !l.trim().is_empty()).collect();
    let total = lines.len();
    let unique = lines.into_iter().collect::<HashSet<_>>().len();
    let duplicates = total.saturating_sub(unique);

    LineStats {
        total,
        unique,
        duplicates,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_windows_line_endings() {
        assert_eq!(normalize_line_endings("a\r\nb"), "a\nb");
    }

    #[test]
    fn preserves_unix_line_endings() {
        assert_eq!(normalize_line_endings("a\nb"), "a\nb");
    }

    #[test]
    fn normalizes_old_mac_line_endings() {
        assert_eq!(normalize_line_endings("a\rb"), "a\nb");
    }

    #[test]
    fn handles_mixed_line_endings() {
        assert_eq!(normalize_line_endings("a\r\nb\rc\nd"), "a\nb\nc\nd");
    }

    #[test]
    fn empty_string_has_zero_words() {
        assert_eq!(count_words(""), 0);
    }

    #[test]
    fn counts_words_correctly() {
        assert_eq!(count_words("hello world"), 2);
        assert_eq!(count_words("  spaces  everywhere  "), 2);
        assert_eq!(count_words("single"), 1);
    }

    #[test]
    fn counts_chars_with_whitespace() {
        assert_eq!(count_chars("hello world", true), 11);
    }

    #[test]
    fn counts_chars_without_whitespace() {
        assert_eq!(count_chars("hello world", false), 10);
    }

    #[test]
    fn counts_unicode_chars() {
        assert_eq!(count_chars("héllo 🌍", true), 7);
        assert_eq!(count_chars("héllo 🌍", false), 6);
    }

    #[test]
    fn counts_lines_correctly() {
        assert_eq!(count_lines(""), 0);
        assert_eq!(count_lines("one"), 1);
        assert_eq!(count_lines("one\ntwo"), 2);
        assert_eq!(count_lines("one\ntwo\nthree"), 3);
    }

    #[test]
    fn sorts_az_and_za() {
        let input = "banana\napple\ncherry";
        assert_eq!(sort_lines_az(input), "apple\nbanana\ncherry");
        assert_eq!(sort_lines_za(input), "cherry\nbanana\napple");
    }

    #[test]
    fn sorts_by_length() {
        let input = "medium\ns\nvery_long_line";
        assert_eq!(sort_lines_by_length(input), "s\nmedium\nvery_long_line");
    }

    #[test]
    fn dedupes_lines_preserving_order() {
        let input = "a\nb\na\nc\nb";
        let res = dedupe_lines(input);
        assert_eq!(res.text, "a\nb\nc");
        assert_eq!(res.removed_count, 2);
    }

    #[test]
    fn calculates_line_stats() {
        let input = "one\ntwo\none\nthree";
        let stats = get_line_stats(input);
        assert_eq!(stats.total, 4);
        assert_eq!(stats.unique, 3);
        assert_eq!(stats.duplicates, 1);
    }
}
