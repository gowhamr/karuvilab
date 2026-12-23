import { runGrammarCheck } from './utils/engine';
import { logger } from '@/src/lib/logger';

export async function runGrammarSmokeCheck(): Promise<void> {
  try {
    const res = await runGrammarCheck("This is a test message. I has very bad grammr.");
    logger.info(`Grammar smoke check completed (${res.errors.length} issues)`, {
      toolId: 'grammar-checker',
      action: 'smoke-check',
    });
  } catch (err: unknown) {
    logger.error("Grammar smoke check failed", { error: String(err) });
  }
}
