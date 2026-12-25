import { describe, expect, it } from 'vitest';
import { parsePgn } from '../chess/parse';
import { cp, ev } from '../analysis/testUtils';
import type { MoveReview } from '../analysis/review';
import { buildExplainInput, buildUserPrompt, type ExplainInput } from './prompt';
import { explainMove, LlmError } from './client';
import { explanationKey } from './cache';

const game = parsePgn('1. e4 e5 2. Nf3 d6 3. d4 *');
const d6 = game.moves[3]; // 2…d6
const review: MoveReview = {
  classification: 'inaccuracy',
  winBefore: 47,
  winAfter: 40,
  loss: 7,
  bestMove: 'b8c6',
  sacrifice: 0,
  ply: d6.ply,
  color: 'b',
  accuracy: 70,
};
const before = ev(d6.fenBefore, [[cp(30), ['b8c6', 'f1b5', 'a7a6']]]);
const after = ev(d6.fenAfter, [[cp(70), ['d2d4', 'e5d4', 'f3d4']]]);

describe('buildExplainInput / buildUserPrompt', () => {
  const input = buildExplainInput(d6, review, before, after, { eco: 'C41', name: 'Philidor Defense', ply: 4 }, 'Kowalski');

  it('converts engine lines to SAN with move numbers', () => {
    expect(input.moveLabel).toBe('2…d6');
    expect(input.bestSan).toBe('Nc6');
    expect(input.bestLine).toBe('2…Nc6 3.Bb5 a6');
    expect(input.replyLine).toBe('3.d4 exd4 4.Nxd4');
    expect(input.classification).toBe('Niedokładność');
  });

  it('puts the facts the model needs into the prompt', () => {
    const p = buildUserPrompt(input);
    expect(p).toContain(`FEN: ${d6.fenBefore}`);
    expect(p).toContain('ruch mają czarne');
    expect(p).toContain('Wykonany ruch: 2…d6 (Kowalski)');
    expect(p).toContain('47% przed ruchem → 40% po ruchu');
    expect(p).toContain('Najlepszy ruch według silnika: Nc6');
    expect(p).toContain('Otwarcie: C41 Philidor Defense');
    expect(p).not.toContain('poświęca');
  });

  it('says so when the played move was the best one', () => {
    const best = buildExplainInput(d6, { ...review, classification: 'best', bestMove: 'd7d6' }, before, after, null);
    expect(best.bestSan).toBeNull();
    expect(buildUserPrompt(best)).toContain('To był najlepszy ruch według silnika.');
  });
});

describe('explanationKey', () => {
  it('ignores move counters but not the model or the move', () => {
    const a = explanationKey('m', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'e7e5');
    const b = explanationKey('m', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 3 9', 'e7e5');
    expect(a).toBe(b);
    expect(explanationKey('other', 'x w - - 0 1', 'e7e5')).not.toBe(explanationKey('m', 'x w - - 0 1', 'e7e5'));
  });
});

// ---- client, against a fake fetch (no network) ----

const INPUT: ExplainInput = buildExplainInput(d6, review, before, after, null);

function sse(events: object[]): string {
  return events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

function streamResponse(texts: string[], stopReason = 'end_turn'): Response {
  const events = [
    {
      type: 'message_start',
      message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } },
    },
    ...(texts.length ? [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }] : []),
    ...texts.map((t) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } })),
    ...(texts.length ? [{ type: 'content_block_stop', index: 0 }] : []),
    { type: 'message_delta', delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 5 } },
    { type: 'message_stop' },
  ];
  return new Response(sse(events), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

function fakeFetch(response: () => Response) {
  const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return response();
  }) as typeof fetch;
  return { fn, calls };
}

describe('explainMove', () => {
  it('streams text and sends a browser request with the user key and fallbacks', async () => {
    const { fn, calls } = fakeFetch(() => streamResponse(['Ruch d6 ', 'jest pasywny.']));
    const deltas: string[] = [];
    const text = await explainMove(INPUT, { apiKey: 'test-key', model: 'claude-opus-5-5', fetch: fn, onText: (d) => deltas.push(d) });

    expect(text).toBe('Ruch d6 jest pasywny.');
    expect(deltas).toEqual(['Ruch d6 ', 'jest pasywny.']);
    expect(calls).toHaveLength(1);
    const { url, headers, body } = calls[0];
    expect(url).toContain('/v1/messages');
    const auth = headers.get('x-api-key') ?? headers.get('authorization')?.replace(/^Bearer /, '');
    expect(auth).toBe('test-key');
    expect(headers.get('anthropic-dangerous-direct-browser-access')).toBe('true');
    expect(headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(body.model).toBe('claude-opus-5-5');
    expect(body.fallbacks).toBe('default');
    expect(body.stream).toBe(true);
    expect(JSON.stringify(body.messages)).toContain('2…d6');
  });

  it('does not ask for a server-side fallback on Haiku', async () => {
    const { fn, calls } = fakeFetch(() => streamResponse(['ok']));
    await explainMove(INPUT, { apiKey: 'k', model: 'claude-haiku-5-5', fetch: fn });
    expect(calls[0].body.fallbacks).toBeUndefined();
    expect(calls[0].headers.get('anthropic-beta')).toBeNull();
  });

  it('turns a refusal into a readable error', async () => {
    const { fn } = fakeFetch(() => streamResponse([], 'refusal'));
    await expect(explainMove(INPUT, { apiKey: 'k', model: 'claude-opus-5-5', fetch: fn })).rejects.toThrow(/odmówił/);
  });

  it('maps a 401 to a message about the API key', async () => {
    const { fn } = fakeFetch(
      () =>
        new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const err = await explainMove(INPUT, { apiKey: 'bad', model: 'claude-opus-5-5', fetch: fn }).catch((e) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect(err.message).toMatch(/Nieprawidłowy klucz API/);
  });
});
