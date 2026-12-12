import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockSend = vi.fn();

vi.mock('resend', () => ({
  Resend: class MockResend {
    emails = {
      send: mockSend,
    };
  },
}));

describe('Feedback Email & Route Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = 're_test_key';
    mockSend.mockResolvedValue({ data: { id: 'msg_123' }, error: null });
  });

  it('escapes HTML in all feedback fields, strips CRLF, and does not send unverified auto-ack email', async () => {
    const { sendFeedbackEmail } = await import('../lib/email');

    await sendFeedbackEmail({
      fromEmail: 'user@example.com\r\nBcc: evil@attacker.test',
      category: '<img src=x onerror=alert(1)>',
      message: 'Hello <b>world</b> & "quotes"',
      ticketId: 'KL-20261206-123456',
      serverTimestamp: '2026-12-06T00:00:00Z',
      diagnosticInfo: JSON.stringify({
        browser: '<script>alert(1)</script>',
        os: 'Linux & "Test"',
      }),
    });

    expect(mockSend).toHaveBeenCalledTimes(1);
    const payload = mockSend.mock.calls[0]?.[0];
    expect(payload.reply_to).toBe('user@example.com Bcc: evil@attacker.test');
    expect(payload.subject).not.toContain('\r');
    expect(payload.subject).not.toContain('\n');
    expect(payload.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(payload.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(payload.html).toContain('&amp; &quot;Test&quot;');
    expect(payload.html).not.toContain('<script>');
  });

  it('rejects disallowed attachment extension, invalid base64, and non-string diagnosticInfo', async () => {
    const { POST } = await import('../../app/api/send-feedback/route');

    const makeReq = (body: Record<string, unknown>) =>
      new NextRequest('http://localhost/api/send-feedback/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

    // Bad attachment extension (.html)
    const badExtRes = await POST(
      makeReq({
        fromEmail: 'qa@example.com',
        category: 'bug',
        message: 'Test message',
        turnstileToken: 'ok-token',
        attachment: { filename: 'payload.html', content: 'PGgxPmhpPC9oMT4=' },
      })
    );
    expect(badExtRes.status).toBe(400);

    // Invalid base64
    const badB64Res = await POST(
      makeReq({
        fromEmail: 'qa@example.com',
        category: 'bug',
        message: 'Test message',
        turnstileToken: 'ok-token',
        attachment: { filename: 'shot.png', content: 'not!valid!base64!' },
      })
    );
    expect(badB64Res.status).toBe(400);

    // Non-string diagnosticInfo
    const badDiagRes = await POST(
      makeReq({
        fromEmail: 'qa@example.com',
        category: 'bug',
        message: 'Test message',
        turnstileToken: 'ok-token',
        diagnosticInfo: { browser: 'obj' },
      })
    );
    expect(badDiagRes.status).toBe(400);

    // Valid PNG attachment succeeds in non-production
    const validRes = await POST(
      makeReq({
        fromEmail: 'qa@example.com',
        category: 'bug',
        message: 'Valid bug report',
        turnstileToken: 'ok-token',
        diagnosticInfo: JSON.stringify({ browser: 'Chromium' }),
        attachment: { filename: '../dir/shot.png', content: 'iVBORw0KGgo=' },
      })
    );
    expect(validRes.status).toBe(200);
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend.mock.calls[0]?.[0]?.attachments?.[0]?.filename).toBe('shot.png');
  });
});
