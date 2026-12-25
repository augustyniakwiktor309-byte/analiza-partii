import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM_PROMPT, buildUserPrompt, type ExplainInput } from './prompt';
import { FALLBACK_MODELS, type LlmModel } from './models';

export class LlmError extends Error {}

export interface ExplainOptions {
  apiKey: string;
  model: LlmModel;
  signal?: AbortSignal;
  /** Called with each piece of text as it streams in. */
  onText?: (delta: string) => void;
  /** For tests. */
  fetch?: typeof fetch;
}

/**
 * Asks Claude to explain a move in words. Runs straight from the browser with the user's own key
 * (no backend), so `dangerouslyAllowBrowser` is required by the SDK.
 */
export async function explainMove(input: ExplainInput, opts: ExplainOptions): Promise<string> {
  const client = new Anthropic({
    apiKey: opts.apiKey,
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
    ...(opts.fetch ? { fetch: opts.fetch } : {}),
  });
  const withFallback = FALLBACK_MODELS.has(opts.model);

  try {
    const stream = client.beta.messages.stream(
      {
        model: opts.model,
        max_tokens: 16000,
        output_config: { effort: 'medium' },
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildUserPrompt(input) }],
        ...(withFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      },
      { signal: opts.signal },
    );
    if (opts.onText) stream.on('text', opts.onText);
    const message = await stream.finalMessage();

    if (message.stop_reason === 'refusal') {
      throw new LlmError('Model odmówił opisania tego ruchu. Spróbuj innego modelu w ustawieniach.');
    }
    const text = message.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('')
      .trim();
    if (!text) throw new LlmError('Model nie zwrócił opisu. Spróbuj ponownie.');
    return text;
  } catch (e) {
    throw toLlmError(e);
  }
}

function toLlmError(e: unknown): Error {
  if (e instanceof LlmError) return e;
  if (e instanceof Anthropic.APIUserAbortError) return new DOMException('Przerwano', 'AbortError');
  if (e instanceof Anthropic.AuthenticationError) return new LlmError('Nieprawidłowy klucz API. Sprawdź go w ustawieniach.');
  if (e instanceof Anthropic.PermissionDeniedError) return new LlmError('Ten klucz API nie ma dostępu do wybranego modelu.');
  if (e instanceof Anthropic.NotFoundError) return new LlmError('Nie znaleziono modelu. Wybierz inny w ustawieniach.');
  if (e instanceof Anthropic.RateLimitError) return new LlmError('Przekroczono limit zapytań. Odczekaj chwilę i spróbuj ponownie.');
  if (e instanceof Anthropic.BadRequestError) {
    return /credit balance/i.test(e.message)
      ? new LlmError('Brak środków na koncie API (Claude Console → Billing).')
      : new LlmError(`Błędne zapytanie: ${e.message}`);
  }
  if (e instanceof Anthropic.APIConnectionError) return new LlmError('Brak połączenia z API. Sprawdź internet.');
  if (e instanceof Anthropic.APIError) return new LlmError(`Błąd API${e.status ? ` (${e.status})` : ''}. Spróbuj ponownie.`);
  return e instanceof Error ? e : new LlmError(String(e));
}
