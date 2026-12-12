import { logger } from '@/src/lib/logger';

// Initialize lazily to avoid build-time errors if API key is missing
let resend: any = null;

const getResend = async () => {
  if (!resend) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      logger.warn('RESEND_API_KEY is not defined. Email functionality will not work.');
      return null;
    }
    try {
      const { Resend } = await import('resend');
      resend = new Resend(apiKey);
    } catch (e) {
      logger.error('Failed to load Resend', { error: e });
      return null;
    }
  }
  return resend;
};

export function escapeHtml(value: unknown): string {
  const str = value == null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripHeaderControlChars(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').trim();
}

interface FeedbackEmailProps {
  fromEmail: string;
  message: string;
  category: string;
  diagnosticInfo?: string;
  ticketId: string;
  serverTimestamp: string;
  attachment?: {
    filename: string;
    content: string;
  };
}

export async function sendFeedbackEmail({
  fromEmail,
  message,
  category,
  diagnosticInfo,
  ticketId,
  serverTimestamp,
  attachment,
}: FeedbackEmailProps) {
  const client = await getResend();
  
  if (!client) {
    throw new Error('Email service is not configured (missing API key)');
  }

  // Parse diagnostic info if it's a JSON string
  let parsedInfo: Record<string, unknown> = {};
  try {
    const raw = diagnosticInfo ? JSON.parse(diagnosticInfo) : {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      parsedInfo = raw as Record<string, unknown>;
    }
  } catch {
    // leave empty if failed
  }

  const safeFromEmail = stripHeaderControlChars(fromEmail);
  const safeCategory = stripHeaderControlChars(category);
  const safeTicketId = stripHeaderControlChars(ticketId);

  const htmlBody = `
    <h2>New Feedback: ${escapeHtml(safeCategory)}</h2>
    <p><strong>From:</strong> ${escapeHtml(safeFromEmail)}</p>
    <p><strong>Ticket ID:</strong> ${escapeHtml(safeTicketId)}</p>
    <p><strong>Submitted At:</strong> ${escapeHtml(serverTimestamp)} (UTC) | Local: ${escapeHtml(parsedInfo.timestamp || 'N/A')}</p>
    <hr/>
    <p><strong>Message:</strong></p>
    <p style="white-space: pre-wrap;">${escapeHtml(message)}</p>
    <hr/>
    <p><strong>Diagnostic Info:</strong></p>
    <ul>
      <li>Browser: ${escapeHtml(parsedInfo.browser || 'N/A')}</li>
      <li>OS: ${escapeHtml(parsedInfo.os || 'N/A')}</li>
      <li>Device: ${escapeHtml(parsedInfo.device || 'N/A')}</li>
      <li>Screen Size: ${escapeHtml(parsedInfo.screenSize || 'N/A')}</li>
      <li>Timezone: ${escapeHtml(parsedInfo.timezone || 'N/A')}</li>
      <li>Language: ${escapeHtml(parsedInfo.language || 'N/A')}</li>
      <li>Theme: ${escapeHtml(parsedInfo.theme || 'N/A')}</li>
      <li>App Version: ${escapeHtml(parsedInfo.appVersion || 'N/A')}</li>
    </ul>
  `;

  // Send to support team only (do not send unverified auto-acknowledgement emails to arbitrary fromEmail)
  const { data, error } = await client.emails.send({
    from: 'KaruviLab Feedback <onboarding@resend.dev>',
    to: [process.env.FEEDBACK_EMAIL || 'gowtham.rg@outlook.com'],
    reply_to: safeFromEmail,
    subject: `[${safeTicketId}] New feedback from ${safeFromEmail}`,
    html: htmlBody,
    attachments: attachment ? [attachment] : undefined,
  });

  if (error) {
    logger.error('Resend SDK Error', { error });
    throw new Error(error.message || 'Failed to send email via Resend');
  }

  return { success: true, data };
}