import { NextResponse } from 'next/server';
import type { Resend } from 'resend';
import { logger } from '@/src/lib/logger';

// Lazy initialization to avoid build-time errors
let resendInstance: Resend | null = null;
const getResend = async () => {
  if (!resendInstance) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return null;
    try {
      const { Resend } = await import('resend');
      resendInstance = new Resend(apiKey);
    } catch (e) {
      logger.error('Failed to load Resend', { error: e });
      return null;
    }
  }
  return resendInstance;
};

const recentSubmissions = new Map<string, number>();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, email, message, subject } = body ?? {};

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof message !== 'string' ||
      !name.trim() ||
      !email.trim() ||
      !message.trim()
    ) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (/[\r\n\x00]/.test(email) || /[\r\n\x00]/.test(name)) {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();
    const sanitizedMessage = message.replace(/\x00/g, '').trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail) || trimmedEmail.length > 100 || trimmedName.length > 120 || sanitizedMessage.length > 4000) {
      return NextResponse.json({ error: 'Invalid input format or length' }, { status: 400 });
    }

    // Duplicate submission cooldown (60 seconds)
    const submissionHash = `${trimmedEmail}:${sanitizedMessage.substring(0, 100)}`;
    const now = Date.now();
    const lastSubmitted = recentSubmissions.get(submissionHash);
    if (lastSubmitted !== undefined && now - lastSubmitted < 60000) {
      return NextResponse.json(
        { error: 'Duplicate submission detected. Please wait a moment before sending again.' },
        { status: 429 }
      );
    }
    recentSubmissions.set(submissionHash, now);
    for (const [key, timestamp] of recentSubmissions.entries()) {
      if (now - timestamp > 120000) {
        recentSubmissions.delete(key);
      }
    }

    const resend = await getResend();
    if (!resend) {
      return NextResponse.json({ error: 'Email service not configured' }, { status: 503 });
    }

    const safeName = trimmedName.replace(/[\r\n\x00]+/g, ' ');
    const safeEmail = trimmedEmail.replace(/[\r\n\x00]+/g, '');
    const safeSubject = (typeof subject === 'string' && subject.trim() ? subject : `New message from ${safeName}`)
      .replace(/[\r\n\x00]+/g, ' ')
      .trim()
      .slice(0, 200);
    const contactRecipient = process.env.CONTACT_EMAIL || 'KaruviLab@proton.me';

    const { error } = await resend.emails.send({
      from: 'KaruviLab Contact <onboarding@resend.dev>',
      to: contactRecipient,
      subject: safeSubject,
      replyTo: safeEmail,
      text: `Name: ${safeName}\nEmail: ${safeEmail}\n\nMessage:\n${sanitizedMessage}`,
    });

    if (error) {
      logger.error('Contact email dispatch failed', { error });
      return NextResponse.json({ error: 'Failed to send message. Please try again later.' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('Contact API error', { error });
    return NextResponse.json({ error: 'Failed to process contact request.' }, { status: 500 });
  }
}
