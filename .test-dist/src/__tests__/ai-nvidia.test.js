import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AIClient } from '../lib/ai-client';
describe('NVIDIA AI Integration', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        global.fetch = vi.fn();
    });
    it('handles valid stream completion', async () => {
        const mockChunks = ['Hello', ' World'];
        const mockStream = new ReadableStream({
            start(controller) {
                mockChunks.forEach(chunk => {
                    const payload = `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`;
                    controller.enqueue(new TextEncoder().encode(payload));
                });
                controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
                controller.close();
            }
        });
        global.fetch.mockResolvedValue({
            ok: true,
            body: mockStream
        });
        const chunks = [];
        await AIClient.streamCompletion({ provider: 'nvidia', messages: [{ role: 'user', content: 'test' }] }, (chunk) => chunks.push(chunk));
        expect(chunks).toEqual(['Hello', ' World']);
    });
    it('handles upstream API error gracefully without exposing keys', async () => {
        global.fetch.mockResolvedValue({
            ok: false,
            status: 401,
            json: () => Promise.resolve({ error: { code: 'AI_UNAUTHORIZED', message: 'Upstream error: 401' } })
        });
        await expect(AIClient.streamCompletion({ provider: 'nvidia', messages: [{ role: 'user', content: 'test' }] }, () => { })).rejects.toThrow('Upstream error: 401');
    });
    it('handles network failure', async () => {
        global.fetch.mockRejectedValue(new Error('Network error'));
        await expect(AIClient.streamCompletion({ provider: 'nvidia', messages: [{ role: 'user', content: 'test' }] }, () => { })).rejects.toThrow('Network error');
    });
    it('handles abort correctly', async () => {
        const error = new Error('AbortError');
        error.name = 'AbortError';
        global.fetch.mockRejectedValue(error);
        await expect(AIClient.streamCompletion({ provider: 'nvidia', messages: [{ role: 'user', content: 'test' }] }, () => { })).rejects.toThrow('AI_ABORTED');
    });
});
