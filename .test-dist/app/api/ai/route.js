import { NextResponse } from 'next/server';
// We must read process.env.NVIDIA_API_KEY
// Validate the request, then stream the response.
export async function POST(req) {
    try {
        const apiKey = process.env.NVIDIA_API_KEY;
        if (!apiKey) {
            return NextResponse.json({ ok: false, error: { code: 'AI_NOT_CONFIGURED', message: 'NVIDIA API key not configured.' } }, { status: 503 });
        }
        const body = await req.json();
        const { messages, provider } = body;
        if (provider !== 'nvidia') {
            return NextResponse.json({ ok: false, error: { code: 'AI_INVALID_REQUEST', message: 'Unsupported provider.' } }, { status: 400 });
        }
        if (!Array.isArray(messages) || messages.length === 0) {
            return NextResponse.json({ ok: false, error: { code: 'AI_INVALID_REQUEST', message: 'Invalid messages array.' } }, { status: 400 });
        }
        // Rate limit check could go here if we had existing infrastructure.
        // We will do a minimal check.
        const maxMessages = 50;
        if (messages.length > maxMessages) {
            return NextResponse.json({ ok: false, error: { code: 'AI_INVALID_REQUEST', message: 'Too many messages.' } }, { status: 400 });
        }
        // Default model if not configured
        const model = process.env.NVIDIA_MODEL || 'meta/llama-3.1-8b-instruct';
        const baseUrl = process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1';
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout
        try {
            const response = await fetch(`${baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    model: model,
                    messages: messages.map((m) => ({
                        role: m.role,
                        content: m.content
                    })),
                    stream: true,
                    max_tokens: 1024
                }),
                signal: controller.signal
            });
            clearTimeout(timeout);
            if (!response.ok) {
                let code = 'AI_UPSTREAM_ERROR';
                if (response.status === 401 || response.status === 403)
                    code = 'AI_UNAUTHORIZED';
                if (response.status === 429)
                    code = 'AI_RATE_LIMITED';
                return NextResponse.json({
                    ok: false,
                    error: { code, message: `Upstream error: ${response.status}` }
                }, { status: response.status });
            }
            // Return the stream directly to the client
            return new Response(response.body, {
                headers: {
                    'Content-Type': 'text/event-stream',
                    'Cache-Control': 'no-cache',
                    'Connection': 'keep-alive',
                }
            });
        }
        catch (e) {
            clearTimeout(timeout);
            if (e.name === 'AbortError') {
                return NextResponse.json({ ok: false, error: { code: 'AI_TIMEOUT', message: 'Upstream timeout.' } }, { status: 504 });
            }
            throw e;
        }
    }
    catch (e) {
        return NextResponse.json({ ok: false, error: { code: 'AI_INVALID_REQUEST', message: 'Malformed request.' } }, { status: 400 });
    }
}
