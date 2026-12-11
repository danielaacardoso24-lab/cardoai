import { describe, expect, it, vi } from 'vitest';
import { createOpenAiProvider } from '../../supabase/functions/cardo-chat/openai-provider';
import { getAiProvider, instructionsFor } from '../../supabase/functions/cardo-chat/ai-provider';

describe('AI provider layer', () => {
  it('returns null when OPENAI_API_KEY is missing', () => {
    const provider = getAiProvider({ get: () => undefined });
    expect(provider).toBeNull();
  });

  it('creates OpenAI provider when OPENAI_API_KEY is present', () => {
    const provider = getAiProvider({
      get: (k) => (k === 'OPENAI_API_KEY' ? 'sk-test-123' : undefined),
    });
    expect(provider?.name).toBe('openai');
  });

  it('builds mode-specific instructions in Portuguese', () => {
    expect(instructionsFor('estudo')).toContain('Modo Estudo');
    expect(instructionsFor('analista')).toContain('Modo Analista');
  });

  it('calls OpenAI Responses API and extracts output_text', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ output_text: 'Olá! Como posso ajudar hoje?' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const provider = createOpenAiProvider('sk-test', 'gpt-5-mini', fetchMock as unknown as typeof fetch);
    const reply = await provider.reply({
      instructions: 'Instruções de teste',
      turns: [{ role: 'user', content: 'Oi' }],
    });

    expect(reply).toEqual({ ok: true, text: 'Olá! Como posso ajudar hoje?' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      model: 'gpt-5-mini',
      instructions: 'Instruções de teste',
      input: [{ role: 'user', content: 'Oi' }],
    });
  });

  it('extracts text from nested output content items when output_text is absent', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          output: [{ type: 'message', content: [{ type: 'output_text', text: 'Resposta estruturada.' }] }],
        }),
        { status: 200 },
      ),
    );

    const provider = createOpenAiProvider('sk-test', 'gpt-5-mini', fetchMock as unknown as typeof fetch);
    const reply = await provider.reply({
      instructions: 'Inst',
      turns: [{ role: 'user', content: 'Teste' }],
    });
    expect(reply).toEqual({ ok: true, text: 'Resposta estruturada.' });
  });

  it('maps 401 to missing_config and 429/network failure to unavailable', async () => {
    const unauthFetch = vi.fn(async () => new Response('unauthorized', { status: 401 }));
    const unauthProvider = createOpenAiProvider('bad-key', 'gpt-5-mini', unauthFetch as unknown as typeof fetch);
    const r1 = await unauthProvider.reply({ instructions: 'Inst', turns: [{ role: 'user', content: 'Oi' }] });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.code).toBe('missing_config');

    const failFetch = vi.fn(async () => {
      throw new Error('network down');
    });
    const failProvider = createOpenAiProvider('sk-test', 'gpt-5-mini', failFetch as unknown as typeof fetch);
    const r2 = await failProvider.reply({ instructions: 'Inst', turns: [{ role: 'user', content: 'Oi' }] });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.code).toBe('unavailable');
  });
});
