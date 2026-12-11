import { describe, expect, it, vi } from 'vitest';
import { handleCardoChatRequest, type SupabaseLikeClient } from '../../supabase/functions/cardo-chat/handler';
import type { AiProvider } from '../../supabase/functions/cardo-chat/ai-provider';

function makeEnv(values: Record<string, string>) {
  return { get: (k: string) => values[k] };
}

function makeSupabaseMock(opts?: { userId?: string | null; missingTable?: boolean }): {
  client: SupabaseLikeClient;
  inserts: Array<{ table: string; row: unknown }>;
} {
  const inserts: Array<{ table: string; row: unknown }> = [];
  const convId = '11111111-1111-4111-8111-111111111111';

  const client: SupabaseLikeClient = {
    auth: {
      getUser: vi.fn(async () =>
        opts?.userId === null
          ? { data: { user: null }, error: { message: 'Invalid token' } }
          : { data: { user: { id: opts?.userId ?? 'user-123' } }, error: null },
      ),
    },
    from: (table: string) => {
      if (opts?.missingTable) {
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: null,
                error: { code: '42P01', message: 'relation does not exist' },
              }),
            }),
          }),
        };
      }

      if (table === 'conversations') {
        return {
          insert: (row: unknown) => {
            inserts.push({ table, row });
            return {
              select: () => ({
                single: async () => ({ data: { id: convId }, error: null }),
              }),
            };
          },
          update: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }

      return {
        insert: async (row: unknown) => {
          inserts.push({ table, row });
          return { error: null };
        },
        select: () => ({
          eq: () => ({
            order: () => ({
              limit: async () => ({
                data: [{ role: 'user', content: 'Olá IA' }],
                error: null,
              }),
            }),
          }),
        }),
      };
    },
  };

  return { client, inserts };
}

describe('cardo-chat Edge Function handler', () => {
  it('handles OPTIONS CORS preflight', async () => {
    const req = new Request('https://edge.local/cardo-chat', { method: 'OPTIONS' });
    const res = await handleCardoChatRequest(req, {
      env: makeEnv({}),
      createSupabaseClient: () => makeSupabaseMock().client,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('rejects requests without Bearer token', async () => {
    const req = new Request('https://edge.local/cardo-chat', {
      method: 'POST',
      body: JSON.stringify({ message: 'Oi', mode: 'geral' }),
    });
    const res = await handleCardoChatRequest(req, {
      env: makeEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }),
      createSupabaseClient: () => makeSupabaseMock().client,
    });
    expect(res.status).toBe(401);
  });

  it('rejects invalid user session', async () => {
    const req = new Request('https://edge.local/cardo-chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer bad.jwt.token' },
      body: JSON.stringify({ message: 'Oi', mode: 'geral' }),
    });
    const res = await handleCardoChatRequest(req, {
      env: makeEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }),
      createSupabaseClient: () => makeSupabaseMock({ userId: null }).client,
    });
    expect(res.status).toBe(401);
  });

  it('returns 503 missing_config when OPENAI_API_KEY is absent', async () => {
    const req = new Request('https://edge.local/cardo-chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid.jwt.token' },
      body: JSON.stringify({ message: 'Oi', mode: 'geral' }),
    });
    const res = await handleCardoChatRequest(req, {
      env: makeEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }),
      createSupabaseClient: () => makeSupabaseMock().client,
    });
    expect(res.status).toBe(503);
    const body = (await res.json()) as { ok: boolean; code: string };
    expect(body.ok).toBe(false);
    expect(body.code).toBe('missing_config');
  });

  it('persists messages and returns AI response when DB and provider succeed', async () => {
    const { client, inserts } = makeSupabaseMock();
    const provider: AiProvider = {
      name: 'openai',
      reply: vi.fn(async () => ({ ok: true as const, text: 'Resposta real da IA.' })),
    };

    const req = new Request('https://edge.local/cardo-chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid.jwt.token' },
      body: JSON.stringify({ message: 'Olá IA', mode: 'estudo' }),
    });
    const res = await handleCardoChatRequest(req, {
      env: makeEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }),
      createSupabaseClient: () => client,
      getProvider: () => provider,
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; reply: string; conversationId: string; persisted: boolean };
    expect(body.ok).toBe(true);
    expect(body.reply).toBe('Resposta real da IA.');
    expect(body.persisted).toBe(true);
    expect(body.conversationId).toBe('11111111-1111-4111-8111-111111111111');
    expect(inserts.map((i) => i.table)).toEqual(['conversations', 'messages', 'messages']);
  });

  it('falls back to request history when database tables are unavailable', async () => {
    const { client } = makeSupabaseMock({ missingTable: true });
    const provider: AiProvider = {
      name: 'openai',
      reply: vi.fn(async ({ turns }) => ({
        ok: true as const,
        text: `Contexto com ${turns.length} mensagens.`,
      })),
    };

    const req = new Request('https://edge.local/cardo-chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid.jwt.token' },
      body: JSON.stringify({
        message: 'Nova pergunta',
        mode: 'geral',
        history: [{ role: 'user', content: 'Pergunta anterior' }],
      }),
    });

    const res = await handleCardoChatRequest(req, {
      env: makeEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }),
      createSupabaseClient: () => client,
      getProvider: () => provider,
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; reply: string; persisted: boolean };
    expect(body.ok).toBe(true);
    expect(body.persisted).toBe(false);
    expect(body.reply).toBe('Contexto com 2 mensagens.');
  });
});
