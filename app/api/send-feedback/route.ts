import { NextRequest, NextResponse } from 'next/server';
import { sendFeedbackEmail } from '@/src/lib/email';
import { logger } from '@/src/lib/logger';

const ALLOWED_CATEGORIES = new Set(['calculation', 'bug', 'performance', 'feature', 'other']);
const ALLOWED_ATTACHMENT_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const MAX_DIAGNOSTIC_LENGTH = 8192;
const MAX_ATTACHMENT_BASE64_LENGTH = Math.floor(2.8 * 1024 * 1024);

function validateAttachment(raw: unknown): { filename: string; content: string } | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid attachment format');
  }
  const { filename, content } = raw as { filename?: unknown; content?: unknown };
  if (typeof filename !== 'string' || typeof content !== 'string') {
    throw new Error('Attachment filename and content must be strings');
  }
  const baseName = filename.split(/[/\\]/).pop()?.trim() ?? '';
  if (!baseName || baseName.length > 120 || baseName.includes('..') || /[\x00-\x1f\x7f]/.test(baseName)) {
    throw new Error('Invalid attachment filename');
  }
  const dotIdx = baseName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? baseName.slice(dotIdx).toLowerCase() : '';
  if (!ALLOWED_ATTACHMENT_EXTS.has(ext)) {
    throw new Error('Only PNG, JPG, JPEG, and WEBP screenshot attachments are allowed');
  }
  const normalizedBase64 = content.replace(/\s+/g, '');
  if (!normalizedBase64 || normalizedBase64.length > MAX_ATTACHMENT_BASE64_LENGTH) {
    throw new Error('Attachment exceeds maximum size of 2MB');
  }
  if (normalizedBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalizedBase64)) {
    throw new Error('Invalid attachment base64 encoding');
  }
  const safeFilename = baseName.replace(/[^A-Za-z0-9._-]/g, '_');
  return { filename: safeFilename, content: normalizedBase64 };
}

const recentSubmissions = new Map<string, number>();

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { fromEmail, message, category, diagnosticInfo, attachment, turnstileToken } = body ?? {};

    if (
      typeof fromEmail !== 'string' ||
      typeof message !== 'string' ||
      typeof category !== 'string' ||
      typeof turnstileToken !== 'string' ||
      !fromEmail.trim() ||
      !message.trim() ||
      !category.trim() ||
      !turnstileToken.trim()
    ) {
      return NextResponse.json(
        { error: 'Missing required fields. Please ensure all fields and bot protection are completed.' },
        { status: 400 }
      );
    }

    // Verify Turnstile Token (fail closed in production; never accept fallback tokens in prod)
    const isProduction = process.env.NODE_ENV === 'production';
    const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;

    if (isProduction) {
      if (!turnstileSecret || turnstileSecret === '1x0000000000000000000000000000000AA') {
        logger.error('Feedback rejected: TURNSTILE_SECRET_KEY is missing or using test key in production');
        return NextResponse.json(
          { error: 'Bot verification service is not configured.' },
          { status: 503 }
        );
      }

      if (turnstileToken.startsWith('cf-fallback-')) {
        return NextResponse.json(
          { error: 'Bot protection verification required. Please disable script blockers and retry.' },
          { status: 400 }
        );
      }

      try {
        const turnstileVerifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `secret=${encodeURIComponent(turnstileSecret)}&response=${encodeURIComponent(turnstileToken)}`,
          signal: AbortSignal.timeout(5000),
        });
        if (!turnstileVerifyRes.ok) {
          logger.error('Turnstile verification returned non-OK status', {
            toolId: 'send-feedback',
            action: 'turnstile-verify',
            error: turnstileVerifyRes.status,
          });
          return NextResponse.json(
            { error: 'Unable to verify bot protection. Please try again.' },
            { status: 503 }
          );
        }
        const turnstileVerifyData = await turnstileVerifyRes.json();
        if (!turnstileVerifyData.success) {
          return NextResponse.json(
            { error: 'Bot protection check failed. Please try again.' },
            { status: 400 }
          );
        }
      } catch (err) {
        logger.error('Turnstile verification request failed', { error: err });
        return NextResponse.json(
          { error: 'Unable to verify bot protection. Please try again.' },
          { status: 503 }
        );
      }
    }

    if (!ALLOWED_CATEGORIES.has(category)) {
      return NextResponse.json(
        { error: 'Invalid feedback category' },
        { status: 400 }
      );
    }

    if (message.length > 2000) {
      return NextResponse.json(
        { error: 'Message exceeds maximum length of 2000 characters' },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (/[\r\n]/.test(fromEmail) || !emailRegex.test(fromEmail) || fromEmail.length > 100) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      );
    }

    if (diagnosticInfo !== undefined && (typeof diagnosticInfo !== 'string' || diagnosticInfo.length > MAX_DIAGNOSTIC_LENGTH)) {
      return NextResponse.json(
        { error: 'Invalid diagnostic info payload' },
        { status: 400 }
      );
    }

    let validatedAttachment: { filename: string; content: string } | undefined;
    try {
      validatedAttachment = validateAttachment(attachment);
    } catch (attachErr) {
      return NextResponse.json(
        { error: attachErr instanceof Error ? attachErr.message : 'Invalid attachment' },
        { status: 400 }
      );
    }

    // Duplicate submission detection (60 seconds)
    const submissionHash = `${fromEmail}:${message.substring(0, 100)}`;
    const now = Date.now();
    if (recentSubmissions.has(submissionHash)) {
      const lastSubmitted = recentSubmissions.get(submissionHash)!;
      if (now - lastSubmitted < 60000) {
        return NextResponse.json(
          { error: 'Duplicate submission detected. Please wait a moment before sending again.' },
          { status: 429 }
        );
      }
    }
    recentSubmissions.set(submissionHash, now);
    
    // Cleanup old submissions to prevent memory leak
    for (const [key, timestamp] of recentSubmissions.entries()) {
      if (now - timestamp > 120000) {
        recentSubmissions.delete(key);
      }
    }

    // Generate ticket ID: KL-YYYYMMDD-XXXXXX
    const dateStr = (new Date().toISOString().split('T')[0] || '').replace(/-/g, '');
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    const ticketId = `KL-${dateStr}-${randomPart}`;
    const serverTimestamp = new Date().toISOString();

    await sendFeedbackEmail({ fromEmail, message, category, diagnosticInfo, ticketId, ...(validatedAttachment ? { attachment: validatedAttachment } : {}), serverTimestamp });

    return NextResponse.json(
      { success: true, message: 'Feedback sent successfully', ticketId },
      { status: 200 }
    );
  } catch (error) {
    logger.error('Feedback API error', { error });
    return NextResponse.json(
      { error: 'Failed to send feedback. Please try again later.' },
      { status: 500 }
    );
  }
}