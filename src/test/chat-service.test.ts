import { describe, expect, it, vi } from 'vitest';
import { createSupabaseEdgeChatService } from '../lib/ai/chat-service';

describe('createSupabaseEdgeChatService', () => {
  it('blocks unauthenticated users before calling Edge Function', async () => {
    const invoke = vi.fn();
    const service = createSupabaseEdgeChatService({
      auth: { getSession: async () => ({ data: { session: null }, error: null }) } as never,
      functions: { invoke } as never,
      from: vi.fn() as never,
    });

    const res = await service.sendMessage({ message: 'Olá', mode: 'geral' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('unauthorized');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('invokes cardo-chat Edge Function and returns real AI reply', async () => {
    const invoke = vi.fn(async () => ({
      data: { ok: true, conversationId: 'conv-1', reply: 'Resposta da OpenAI via Edge Function.' },
      error: null,
    }));

    const service = createSupabaseEdgeChatService({
      auth: {
        getSession: async () => ({
          data: { session: { access_token: 'jwt-123' } },
          error: null,
        }),
      } as never,
      functions: { invoke } as never,
      from: vi.fn() as never,
    });

    const res = await service.sendMessage({ message: 'Me ajude', mode: 'criativo' });
    expect(res).toEqual({
      ok: true,
      conversationId: 'conv-1',
      reply: 'Resposta da OpenAI via Edge Function.',
    });
    expect(invoke).toHaveBeenCalledWith('cardo-chat', {
      headers: { Authorization: 'Bearer jwt-123' },
      body: { message: 'Me ajude', mode: 'criativo' },
    });
  });

  it('extracts structured JSON errors from Edge Function HTTP responses', async () => {
    const errorResponse = new Response(
      JSON.stringify({ ok: false, code: 'missing_config', error: 'Falta OPENAI_API_KEY no Supabase.' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );
    const invoke = vi.fn(async () => ({
      data: null,
      error: { context: errorResponse },
    }));

    const service = createSupabaseEdgeChatService({
      auth: {
        getSession: async () => ({
          data: { session: { access_token: 'jwt-123' } },
          error: null,
        }),
      } as never,
      functions: { invoke } as never,
      from: vi.fn() as never,
    });

    const res = await service.sendMessage({ message: 'Olá', mode: 'geral' });
    expect(res).toEqual({
      ok: false,
      code: 'missing_config',
      error: 'Falta OPENAI_API_KEY no Supabase.',
    });
  });
});
