/** Klien minimal untuk API yang kompatibel dengan OpenAI Chat Completions (mis. Groq). */
export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
}

export type LlmErrorCode = 'TIMEOUT' | 'RATE_LIMITED' | 'PROVIDER_ERROR';

export class LlmError extends Error {
  constructor(public code: LlmErrorCode, message = code as string) {
    super(message);
  }
}

export async function chat(
  config: LlmConfig,
  body: Record<string, unknown>,
  deadline: number,
  usage: Usage,
  retried = false,
): Promise<LlmMessage> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new LlmError('TIMEOUT');

  // Parameter khusus model gpt-oss; provider/model lain bisa menolaknya.
  const reasoning = config.model.includes('gpt-oss')
    ? { reasoning_effort: 'medium', include_reasoning: false }
    : {};

  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model: config.model, ...reasoning, ...body }),
      signal: AbortSignal.timeout(remaining),
    });
  } catch (error) {
    throw new LlmError((error as Error).name === 'TimeoutError' ? 'TIMEOUT' : 'PROVIDER_ERROR');
  }

  if (res.status === 429) {
    const wait = Number(res.headers?.get('retry-after')) * 1000;
    if (!retried && wait > 0 && Date.now() + wait < deadline) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      return chat(config, body, deadline, usage, true);
    }
    throw new LlmError('RATE_LIMITED');
  }
  if (!res.ok) throw new LlmError('PROVIDER_ERROR', `HTTP ${res.status}`);

  const json = (await res.json().catch(() => null)) as {
    choices?: { message?: LlmMessage }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  } | null;
  const message = json?.choices?.[0]?.message;
  if (!message) throw new LlmError('PROVIDER_ERROR', 'Respons kosong');
  usage.promptTokens += json?.usage?.prompt_tokens ?? 0;
  usage.completionTokens += json?.usage?.completion_tokens ?? 0;
  return message;
}
