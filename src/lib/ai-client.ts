import { resolveApiUrl } from '@/src/lib/api-config';

export type AIErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_INVALID_REQUEST"
  | "AI_UNAUTHORIZED"
  | "AI_RATE_LIMITED"
  | "AI_TIMEOUT"
  | "AI_UPSTREAM_ERROR"
  | "AI_INVALID_RESPONSE"
  | "AI_ABORTED";

export interface AIError {
  code: AIErrorCode;
  message: string;
}

export interface AIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AIRequest {
  provider: 'nvidia';
  messages: AIMessage[];
}

export class AIClient {
  static async streamCompletion(
    request: AIRequest,
    onChunk: (text: string) => void,
    abortSignal?: AbortSignal
  ): Promise<void> {
    try {
      const res = await fetch(resolveApiUrl('/api/ai'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: abortSignal || null
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        if (errorData?.error) {
          throw new Error(errorData.error.message);
        }
        throw new Error(`HTTP error ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No stream in response');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        
        // Parse SSE
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices?.[0]?.delta?.content;
              if (content) {
                onChunk(content);
              }
            } catch (e) {
              // Ignore malformed chunks
            }
          }
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw new Error('AI_ABORTED');
      }
      throw err;
    }
  }
}
