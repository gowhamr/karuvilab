import { describe, it, expect, vi } from 'vitest';
import { sortLinesAZSync, sortLinesZASync, sortLinesByLengthSync, reverseLinesSync, trimLinesSync, dedupeLinesSync, getLineStatsSync, sortLinesAZ, dedupeLines, getLineStats, } from '../../lib/text-sorter-utils';
describe('Text Sorter & Deduper — Specification & Parity Tests', () => {
    it('sorts lines alphabetically A-Z ignoring empty lines', () => {
        const input = 'banana\n\napple\n  \ncherry';
        const result = sortLinesAZSync(input);
        expect(result).toBe('apple\nbanana\ncherry');
    });
    it('handles Windows CRLF line endings identically to LF', () => {
        const input = 'zebra\r\napple\r\nmango\r\n';
        const result = sortLinesAZSync(input);
        expect(result).toBe('apple\nmango\nzebra');
    });
    it('sorts lines reverse-alphabetically Z-A', () => {
        const input = 'banana\napple\ncherry';
        const result = sortLinesZASync(input);
        expect(result).toBe('cherry\nbanana\napple');
    });
    it('sorts lines by length in ascending order', () => {
        const input = 'medium\ns\nvery_long_line\nhi';
        const result = sortLinesByLengthSync(input);
        expect(result).toBe('s\nhi\nmedium\nvery_long_line');
    });
    it('reverses the order of lines', () => {
        const input = 'first\nsecond\nthird';
        const result = reverseLinesSync(input);
        expect(result).toBe('third\nsecond\nfirst');
    });
    it('trims whitespace from lines', () => {
        const input = '  first  \n\tsecond\t\n  third';
        const result = trimLinesSync(input);
        expect(result).toBe('first\nsecond\nthird');
    });
    it('deduplicates lines preserving the order of first appearance', () => {
        const input = 'apple\nbanana\napple\ncherry\nbanana\ndate';
        const result = dedupeLinesSync(input);
        expect(result.text).toBe('apple\nbanana\ncherry\ndate');
        expect(result.removedCount).toBe(2);
    });
    it('calculates line statistics correctly', () => {
        const input = 'apple\nbanana\napple\ncherry\nbanana\ndate';
        const stats = getLineStatsSync(input);
        expect(stats.total).toBe(6);
        expect(stats.unique).toBe(4);
        expect(stats.duplicates).toBe(2);
    });
    it('delegates to native Tauri commands when running in native shell', async () => {
        if (typeof window !== 'undefined') {
            const mockInvoke = vi.fn().mockImplementation((cmd) => {
                if (cmd === 'text_sort_az')
                    return Promise.resolve('mock-sorted-az');
                if (cmd === 'text_dedupe')
                    return Promise.resolve({ text: 'mock-deduped', removedCount: 5 });
                if (cmd === 'text_line_stats')
                    return Promise.resolve({ total: 10, unique: 8, duplicates: 2 });
                return Promise.resolve(null);
            });
            window.__TAURI_INTERNALS__ = { invoke: mockInvoke };
            try {
                const sorted = await sortLinesAZ('sample text');
                expect(mockInvoke).toHaveBeenCalledWith('text_sort_az', { input: 'sample text' });
                expect(sorted).toBe('mock-sorted-az');
                const deduped = await dedupeLines('sample text');
                expect(mockInvoke).toHaveBeenCalledWith('text_dedupe', { input: 'sample text' });
                expect(deduped).toEqual({ text: 'mock-deduped', removedCount: 5 });
                const stats = await getLineStats('sample text');
                expect(mockInvoke).toHaveBeenCalledWith('text_line_stats', { input: 'sample text' });
                expect(stats).toEqual({ total: 10, unique: 8, duplicates: 2 });
            }
            finally {
                delete window.__TAURI_INTERNALS__;
            }
        }
    });
    it('falls back to TypeScript implementation when running in browser', async () => {
        if (typeof window !== 'undefined') {
            delete window.__TAURI_INTERNALS__;
        }
        const sorted = await sortLinesAZ('dog\ncat\nbird');
        expect(sorted).toBe('bird\ncat\ndog');
        const deduped = await dedupeLines('a\nb\na');
        expect(deduped).toEqual({ text: 'a\nb', removedCount: 1 });
    });
});
