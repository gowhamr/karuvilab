//! Diff engine — Line-by-line and character-level LCS diff algorithm
//!
//! Deterministic, pure-function diff implementation matching KaruviLab's
//! web worker specification.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DiffType {
    Equal,
    Added,
    Removed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DiffLine {
    pub r#type: DiffType,
    pub text: String,
    #[serde(rename = "lineA", skip_serializing_if = "Option::is_none")]
    pub line_a: Option<usize>,
    #[serde(rename = "lineB", skip_serializing_if = "Option::is_none")]
    pub line_b: Option<usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CharPart {
    pub text: String,
    pub changed: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CharDiffResult {
    pub a: Vec<CharPart>,
    pub b: Vec<CharPart>,
}

fn split_lines<'a>(text: &'a str) -> Vec<&'a str> {
    if text.is_empty() {
        return vec![""];
    }
    text.split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .collect()
}

fn normalize<'a>(s: &'a str, ignore_ws: bool) -> &'a str {
    if ignore_ws {
        s.trim()
    } else {
        s
    }
}

/// Compute line-by-line difference between two texts using LCS.
///
/// Returns a list of `DiffLine` objects compatible with KaruviLab's diff-checker UI.
pub fn compute_line_diff(text_a: &str, text_b: &str, ignore_ws: bool) -> Vec<DiffLine> {
    if text_a.is_empty() && text_b.is_empty() {
        return Vec::new();
    }

    let lines_a = split_lines(text_a);
    let lines_b = split_lines(text_b);

    let m = lines_a.len();
    let n = lines_b.len();

    // Guard against excessive memory usage on very large inputs (> 10M cells)
    if m.saturating_mul(n) > 10_000_000 {
        let mut result = Vec::with_capacity(m + n);
        for (i, line) in lines_a.iter().enumerate() {
            result.push(DiffLine {
                r#type: DiffType::Removed,
                text: (*line).to_string(),
                line_a: Some(i + 1),
                line_b: None,
            });
        }
        for (j, line) in lines_b.iter().enumerate() {
            result.push(DiffLine {
                r#type: DiffType::Added,
                text: (*line).to_string(),
                line_a: None,
                line_b: Some(j + 1),
            });
        }
        return result;
    }

    // Flattened (m + 1) * (n + 1) DP table for cache efficiency
    let stride = n + 1;
    let mut dp = vec![0u32; (m + 1) * stride];

    for i in (0..m).rev() {
        for j in (0..n).rev() {
            let idx = i * stride + j;
            if normalize(lines_a[i], ignore_ws) == normalize(lines_b[j], ignore_ws) {
                dp[idx] = dp[(i + 1) * stride + (j + 1)] + 1;
            } else {
                let down = dp[(i + 1) * stride + j];
                let right = dp[i * stride + (j + 1)];
                dp[idx] = down.max(right);
            }
        }
    }

    let mut result = Vec::new();
    let mut i = 0;
    let mut j = 0;
    let mut line_a = 1;
    let mut line_b = 1;

    while i < m && j < n {
        if normalize(lines_a[i], ignore_ws) == normalize(lines_b[j], ignore_ws) {
            result.push(DiffLine {
                r#type: DiffType::Equal,
                text: lines_a[i].to_string(),
                line_a: Some(line_a),
                line_b: Some(line_b),
            });
            line_a += 1;
            line_b += 1;
            i += 1;
            j += 1;
        } else if dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)] {
            result.push(DiffLine {
                r#type: DiffType::Removed,
                text: lines_a[i].to_string(),
                line_a: Some(line_a),
                line_b: None,
            });
            line_a += 1;
            i += 1;
        } else {
            result.push(DiffLine {
                r#type: DiffType::Added,
                text: lines_b[j].to_string(),
                line_a: None,
                line_b: Some(line_b),
            });
            line_b += 1;
            j += 1;
        }
    }

    while i < m {
        result.push(DiffLine {
            r#type: DiffType::Removed,
            text: lines_a[i].to_string(),
            line_a: Some(line_a),
            line_b: None,
        });
        line_a += 1;
        i += 1;
    }

    while j < n {
        result.push(DiffLine {
            r#type: DiffType::Added,
            text: lines_b[j].to_string(),
            line_a: None,
            line_b: Some(line_b),
        });
        line_b += 1;
        j += 1;
    }

    result
}

/// Compute character-level diff between two lines using LCS.
pub fn compute_char_diff(a: &str, b: &str) -> CharDiffResult {
    let chars_a: Vec<char> = a.chars().collect();
    let chars_b: Vec<char> = b.chars().collect();

    let m = chars_a.len();
    let n = chars_b.len();

    let stride = n + 1;
    let mut dp = vec![0u32; (m + 1) * stride];

    for i in (0..m).rev() {
        for j in (0..n).rev() {
            let idx = i * stride + j;
            if chars_a[i] == chars_b[j] {
                dp[idx] = dp[(i + 1) * stride + (j + 1)] + 1;
            } else {
                let down = dp[(i + 1) * stride + j];
                let right = dp[i * stride + (j + 1)];
                dp[idx] = down.max(right);
            }
        }
    }

    let mut parts_a = Vec::new();
    let mut parts_b = Vec::new();

    let mut i = 0;
    let mut j = 0;

    while i < m && j < n {
        if chars_a[i] == chars_b[j] {
            parts_a.push(CharPart {
                text: chars_a[i].to_string(),
                changed: false,
            });
            parts_b.push(CharPart {
                text: chars_b[j].to_string(),
                changed: false,
            });
            i += 1;
            j += 1;
        } else if dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)] {
            parts_a.push(CharPart {
                text: chars_a[i].to_string(),
                changed: true,
            });
            i += 1;
        } else {
            parts_b.push(CharPart {
                text: chars_b[j].to_string(),
                changed: true,
            });
            j += 1;
        }
    }

    while i < m {
        parts_a.push(CharPart {
            text: chars_a[i].to_string(),
            changed: true,
        });
        i += 1;
    }

    while j < n {
        parts_b.push(CharPart {
            text: chars_b[j].to_string(),
            changed: true,
        });
        j += 1;
    }

    CharDiffResult {
        a: parts_a,
        b: parts_b,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_inputs_yield_empty_diff() {
        let diff = compute_line_diff("", "", false);
        assert!(diff.is_empty());
    }

    #[test]
    fn identical_single_line() {
        let diff = compute_line_diff("hello", "hello", false);
        assert_eq!(diff.len(), 1);
        assert_eq!(diff[0].r#type, DiffType::Equal);
        assert_eq!(diff[0].text, "hello");
        assert_eq!(diff[0].line_a, Some(1));
        assert_eq!(diff[0].line_b, Some(1));
    }

    #[test]
    fn simple_addition_and_removal() {
        let a = "line1\nline2";
        let b = "line1\nline3";
        let diff = compute_line_diff(a, b, false);

        assert_eq!(diff.len(), 3);
        assert_eq!(diff[0].r#type, DiffType::Equal);
        assert_eq!(diff[0].text, "line1");

        assert_eq!(diff[1].r#type, DiffType::Removed);
        assert_eq!(diff[1].text, "line2");
        assert_eq!(diff[1].line_a, Some(2));
        assert_eq!(diff[1].line_b, None);

        assert_eq!(diff[2].r#type, DiffType::Added);
        assert_eq!(diff[2].text, "line3");
        assert_eq!(diff[2].line_a, None);
        assert_eq!(diff[2].line_b, Some(2));
    }

    #[test]
    fn handles_windows_crlf() {
        let a = "alpha\r\nbeta";
        let b = "alpha\nbeta";
        let diff = compute_line_diff(a, b, false);

        assert_eq!(diff.len(), 2);
        assert_eq!(diff[0].r#type, DiffType::Equal);
        assert_eq!(diff[0].text, "alpha");
        assert_eq!(diff[1].r#type, DiffType::Equal);
        assert_eq!(diff[1].text, "beta");
    }

    #[test]
    fn respects_ignore_whitespace() {
        let a = "  padded  \nexact";
        let b = "padded\nexact";

        let strict_diff = compute_line_diff(a, b, false);
        assert_eq!(strict_diff.len(), 3); // removed, added, equal

        let lenient_diff = compute_line_diff(a, b, true);
        assert_eq!(lenient_diff.len(), 2); // equal, equal
        assert_eq!(lenient_diff[0].r#type, DiffType::Equal);
    }

    #[test]
    fn unicode_and_emoji_character_diff() {
        let a = "hello 🌍 world";
        let b = "hello 🚀 world";
        let char_diff = compute_char_diff(a, b);

        assert!(!char_diff.a.is_empty());
        assert!(!char_diff.b.is_empty());

        let changed_a: Vec<&str> = char_diff
            .a
            .iter()
            .filter(|p| p.changed)
            .map(|p| p.text.as_str())
            .collect();
        let changed_b: Vec<&str> = char_diff
            .b
            .iter()
            .filter(|p| p.changed)
            .map(|p| p.text.as_str())
            .collect();

        assert_eq!(changed_a, vec!["🌍"]);
        assert_eq!(changed_b, vec!["🚀"]);
    }
}
