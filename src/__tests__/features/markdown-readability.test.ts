import { describe, it, expect } from 'vitest';
import { countSyllablesInWord, calculateReadability } from '../../features/markdown/utils/readability';

describe('Markdown Readability & Timing Metrics', () => {
  it('counts syllables in words accurately', () => {
    expect(countSyllablesInWord('cat')).toBe(1);
    expect(countSyllablesInWord('water')).toBe(2);
    expect(countSyllablesInWord('computer')).toBe(3);
    expect(countSyllablesInWord('engineering')).toBe(4);
  });

  it('calculates reading time and speaking time correctly', () => {
    // 260 words broken into 15 natural sentences
    const sentences = Array.from({ length: 15 }, (_, i) => `This is sentence number ${i + 1} with simple clear words to test readability.`).join(' ');
    const metrics = calculateReadability(sentences);

    expect(metrics.words).toBeGreaterThanOrEqual(150);
    expect(metrics.readingTimeMin).toBeGreaterThanOrEqual(1);
    expect(metrics.speakingTimeMin).toBeGreaterThanOrEqual(1);
    expect(metrics.fleschScore).toBeGreaterThan(50);
  });

  it('ignores code blocks, html tags, and formatting in readability prose analysis', () => {
    const md = `
# Title

\`\`\`javascript
const longCode = "some long technical snippet with lots of words and symbols";
function calculate() { return 42; }
\`\`\`

Here is a simple sentence for readers. And here is a second clean sentence.
`;

    const metrics = calculateReadability(md);
    expect(metrics.sentences).toBe(2);
    expect(metrics.words).toBeGreaterThan(0);
    expect(metrics.words).toBeLessThan(25);
  });

  it('handles empty input gracefully', () => {
    const metrics = calculateReadability('');
    expect(metrics.words).toBe(0);
    expect(metrics.readingTimeMin).toBe(0);
    expect(metrics.speakingTimeMin).toBe(0);
  });
});
