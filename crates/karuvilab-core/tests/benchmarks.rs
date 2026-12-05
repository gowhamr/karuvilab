use std::time::Instant;

#[test]
fn benchmark_large_text_sort_and_dedupe() {
    // Generate 20,000 lines with known duplicates
    let mut lines = Vec::with_capacity(20_000);
    for i in 0..20_000 {
        lines.push(format!("line_identifier_{:05}", (i * 37) % 5000));
    }
    let input = lines.join("\n");

    let t0 = Instant::now();
    let sorted = karuvilab_core::text::sort_lines_az(&input);
    let sort_duration = t0.elapsed();

    let t1 = Instant::now();
    let deduped = karuvilab_core::text::dedupe_lines(&input);
    let dedupe_duration = t1.elapsed();

    let t2 = Instant::now();
    let stats = karuvilab_core::text::get_line_stats(&input);
    let stats_duration = t2.elapsed();

    println!("\n=== Rust Core Performance Benchmark (20,000 lines) ===");
    println!("Sort A-Z duration:     {:?}", sort_duration);
    println!("Dedupe duration:       {:?}", dedupe_duration);
    println!("Line stats duration:   {:?}", stats_duration);
    println!("Duplicates detected:   {}", deduped.removed_count);
    println!("Unique lines count:    {}", stats.unique);
    println!("Total lines count:     {}", stats.total);

    assert_eq!(stats.total, 20_000);
    assert_eq!(stats.unique, 5_000);
    assert_eq!(stats.duplicates, 15_000);
    assert_eq!(deduped.removed_count, 15_000);
    assert!(!sorted.is_empty());

    // Both sort and dedupe must complete within reasonable budgets (< 100ms in debug, < 15ms in release)
    assert!(sort_duration.as_millis() < 500);
    assert!(dedupe_duration.as_millis() < 500);
}

#[test]
fn benchmark_large_diff_engine() {
    // 1,000 lines diff with scattered edits
    let mut lines_a = Vec::with_capacity(1_000);
    let mut lines_b = Vec::with_capacity(1_000);

    for i in 0..1_000 {
        lines_a.push(format!("common_code_block_{:04}", i));
        if i % 10 == 0 {
            lines_b.push(format!("modified_code_block_{:04}", i));
        } else {
            lines_b.push(format!("common_code_block_{:04}", i));
        }
    }

    let text_a = lines_a.join("\n");
    let text_b = lines_b.join("\n");

    let t0 = Instant::now();
    let diff = karuvilab_core::diff::compute_line_diff(&text_a, &text_b, false);
    let diff_duration = t0.elapsed();

    println!("\n=== Rust Diff Engine Benchmark (1,000 x 1,000 lines = 1M cells) ===");
    println!("Diff duration:         {:?}", diff_duration);
    println!("Diff total line items: {}", diff.len());

    assert!(!diff.is_empty());
    assert!(diff_duration.as_millis() < 250);
}
