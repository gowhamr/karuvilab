import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../../app/api/ai/route';
describe('POST /api/ai', () => {
    let mockRequest;
    beforeEach(() => {
        vi.clearAllMocks();
        process.env.NVIDIA_API_KEY = 'test_key';
        mockRequest = {
            json: vi.fn().mockResolvedValue({
                provider: 'nvidia',
                messages: [{ role: 'user', content: 'hello' }]
            })
        };
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            body: new ReadableStream()
        });
    });
    it('rejects if NVIDIA_API_KEY is not set', async () => {
        delete process.env.NVIDIA_API_KEY;
        const response = await POST(mockRequest);
        expect(response.status).toBe(503);
        const data = await response.json();
        expect(data.error.code).toBe('AI_NOT_CONFIGURED');
    });
    it('rejects invalid provider', async () => {
        mockRequest.json.mockResolvedValue({
            provider: 'openai',
            messages: [{ role: 'user', content: 'hello' }]
        });
        const response = await POST(mockRequest);
        expect(response.status).toBe(400);
        const data = await response.json();
        expect(data.error.code).toBe('AI_INVALID_REQUEST');
    });
    it('rejects empty messages', async () => {
        mockRequest.json.mockResolvedValue({
            provider: 'nvidia',
            messages: []
        });
        const response = await POST(mockRequest);
        expect(response.status).toBe(400);
        const data = await response.json();
        expect(data.error.code).toBe('AI_INVALID_REQUEST');
    });
    it('sends correct headers to NVIDIA', async () => {
        process.env.NVIDIA_API_KEY = 'super_secret_key';
        const response = await POST(mockRequest);
        expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/chat/completions'), expect.objectContaining({
            headers: {
                'Authorization': 'Bearer super_secret_key',
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        }));
        expect(response.status).toBe(200);
    });
});
