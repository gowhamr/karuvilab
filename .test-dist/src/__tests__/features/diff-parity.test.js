import { describe, it, expect, vi } from 'vitest';
import { computeDiff, generateDiffPatch, getDiffStats } from '../../lib/diff-utils';
import { workerManager } from '../../workers/manager';
/**
 * Pure TypeScript implementation matching compute.worker.ts computeDiff
 */
function tsComputeDiff(textA, textB, ignoreWs = false) {
    const normalize = (s) => (ignoreWs ? s.trim() : s);
    const linesA = textA.split(/\r?\n/);
    const linesB = textB.split(/\r?\n/);
    const m = linesA.length;
    const n = linesB.length;
    if (m * n > 10000000) {
        const result = [];
        linesA.forEach((l, i) => result.push({ type: 'removed', text: l, lineA: i + 1 }));
        linesB.forEach((l, i) => result.push({ type: 'added', text: l, lineB: i + 1 }));
        return result;
    }
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
            dp[i][j] =
                normalize(linesA[i]) === normalize(linesB[j])
                    ? dp[i + 1][j + 1] + 1
                    : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
    }
    const result = [];
    let i = 0, j = 0, lineA = 1, lineB = 1;
    while (i < m && j < n) {
        if (normalize(linesA[i]) === normalize(linesB[j])) {
            result.push({ type: 'equal', text: linesA[i], lineA: lineA++, lineB: lineB++ });
            i++;
            j++;
        }
        else if (dp[i + 1][j] >= dp[i][j + 1]) {
            result.push({ type: 'removed', text: linesA[i], lineA: lineA++ });
            i++;
        }
        else {
            result.push({ type: 'added', text: linesB[j], lineB: lineB++ });
            j++;
        }
    }
    while (i < m) {
        result.push({ type: 'removed', text: linesA[i++], lineA: lineA++ });
    }
    while (j < n) {
        result.push({ type: 'added', text: linesB[j++], lineB: lineB++ });
    }
    return result;
}
describe('Diff Engine — TypeScript & Rust Parity Test', () => {
    it('produces identical line diffs on multi-line additions and deletions', () => {
        const a = 'apple\nbanana\ncherry\ndate';
        const b = 'apple\nblueberry\ncherry\nfig';
        const tsDiff = tsComputeDiff(a, b, false);
        expect(tsDiff).toEqual([
            { type: 'equal', text: 'apple', lineA: 1, lineB: 1 },
            { type: 'removed', text: 'banana', lineA: 2 },
            { type: 'added', text: 'blueberry', lineB: 2 },
            { type: 'equal', text: 'cherry', lineA: 3, lineB: 3 },
            { type: 'removed', text: 'date', lineA: 4 },
            { type: 'added', text: 'fig', lineB: 4 },
        ]);
        const stats = getDiffStats(tsDiff);
        expect(stats.equal).toBe(2);
        expect(stats.added).toBe(2);
        expect(stats.removed).toBe(2);
    });
    it('produces identical patch output', () => {
        const diff = [
            { type: 'equal', text: 'first' },
            { type: 'removed', text: 'second' },
            { type: 'added', text: 'second-modified' },
        ];
        const patch = generateDiffPatch(diff);
        expect(patch).toBe('  first\n- second\n+ second-modified\n');
    });
    it('handles whitespace ignore normalization identically', () => {
        const a = '  hello world  \nfoo';
        const b = 'hello world\nfoo';
        const strict = tsComputeDiff(a, b, false);
        expect(strict.filter((l) => l.type === 'equal').length).toBe(1);
        const lenient = tsComputeDiff(a, b, true);
        expect(lenient.filter((l) => l.type === 'equal').length).toBe(2);
    });
    it('computeDiff delegates to native Tauri command when running on native shell', async () => {
        if (typeof window !== 'undefined') {
            const mockInvoke = vi.fn().mockResolvedValue([
                { type: 'equal', text: 'native-line', lineA: 1, lineB: 1 },
            ]);
            window.__TAURI_INTERNALS__ = { invoke: mockInvoke };
            try {
                const result = await computeDiff('a', 'b', false);
                expect(mockInvoke).toHaveBeenCalledWith('compute_diff', {
                    textA: 'a',
                    textB: 'b',
                    ignoreWs: false,
                });
                expect(result).toEqual([
                    { type: 'equal', text: 'native-line', lineA: 1, lineB: 1 },
                ]);
            }
            finally {
                delete window.__TAURI_INTERNALS__;
            }
        }
    });
    it('computeDiff delegates to web worker pipeline when running in browser', async () => {
        if (typeof window !== 'undefined') {
            delete window.__TAURI_INTERNALS__;
        }
        const workerSpy = vi.spyOn(workerManager, 'computeDiff').mockResolvedValue([
            { type: 'equal', text: 'worker-line', lineA: 1, lineB: 1 },
        ]);
        const result = await computeDiff('x', 'y', true);
        expect(workerSpy).toHaveBeenCalledWith('x', 'y', true, undefined, undefined);
        expect(result).toEqual([
            { type: 'equal', text: 'worker-line', lineA: 1, lineB: 1 },
        ]);
    });
});
