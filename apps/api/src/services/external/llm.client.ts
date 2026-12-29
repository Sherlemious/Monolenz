import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import { Logger } from '../../utils/logger';
import { ServiceError } from '../base.service';

const logger = new Logger('LlmClient');

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';
const DEFAULT_TIMEOUT_MS = 45_000;

export type LlmJsonRequest = {
  system: string;
  user: string;
  schemaName?: string;
  timeoutMs?: number;
};

export function isLlmConfigured(): boolean {
  return Boolean(process.env.AI_API_KEY?.trim());
}

function getConfig() {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    throw new ServiceError('AI features are not available right now.', null, HTTP_STATUS_CODES.SERVICE_UNAVAILABLE);
  }

  return {
    apiKey,
    baseURL: process.env.AI_BASE_URL?.trim() || DEFAULT_BASE_URL,
    model: process.env.AI_MODEL?.trim() || DEFAULT_MODEL,
  };
}

export async function completeJson(request: LlmJsonRequest): Promise<unknown> {
  const { apiKey, baseURL, model } = getConfig();
  const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let completion: { choices?: { message?: { content?: string | null } }[] };
  try {
    const response = await fetch(`${baseURL.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 500)}`);
    completion = (await response.json()) as typeof completion;
  } catch (error) {
    // The provider's message can name our account or model, so it goes to the log only.
    logger.error('AI request failed', { error: error as Error });
    throw new ServiceError('The AI service did not answer. Please try again.', null, HTTP_STATUS_CODES.BAD_GATEWAY);
  }

  const content = completion.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new ServiceError('AI returned an empty response', null, HTTP_STATUS_CODES.BAD_GATEWAY);
  }

  try {
    return JSON.parse(content) as unknown;
  } catch (error) {
    throw new ServiceError('AI returned invalid JSON', error, HTTP_STATUS_CODES.BAD_GATEWAY);
  }
}
