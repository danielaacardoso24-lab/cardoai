import { getAiProvider, instructionsFor, type AiProvider, type ChatTurn, type EnvReader } from './ai-provider.ts';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface SupabaseQueryError {
  code?: string;
  message?: string;
}

export interface SupabaseLikeClient {
  auth: {
    getUser(token?: string): Promise<{ data: { user: { id: string } | null }; error: SupabaseQueryError | null }>;
  };
  from(table: string): any;
}

export interface HandlerDeps {
  env: EnvReader;
  createSupabaseClient: (url: string, key: string, authHeader: string) => SupabaseLikeClient;
  getProvider?: (env: EnvReader) => AiProvider | null;
}

function jsonResponse(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function isMissingTableError(error: SupabaseQueryError | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: ChatTurn[] = [];
  for (const item of raw.slice(-20)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim()) {
      turns.push({ role, content: content.trim().slice(0, 4000) });
    }
  }
  return turns;
}

export async function handleCardoChatRequest(req: Request, deps: HandlerDeps): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { ok: false, code: 'method_not_allowed', error: 'Método não permitido. Use POST.' },
      405,
    );
  }

  const authHeader = req.headers.get('Authorization') ?? req.headers.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(
      {
        ok: false,
        code: 'unauthorized',
        error: 'Você precisa entrar na sua conta para conversar com o Cardo.AI.',
      },
      401,
    );
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return jsonResponse(
      {
        ok: false,
        code: 'unauthorized',
        error: 'Token de autenticação ausente. Entre novamente na sua conta.',
      },
      401,
    );
  }

  const supabaseUrl = deps.env.get('SUPABASE_URL')?.trim();
  const supabaseKey =
    deps.env.get('SUPABASE_ANON_KEY')?.trim() || deps.env.get('SUPABASE_PUBLISHABLE_KEY')?.trim();

  if (!supabaseUrl || !supabaseKey) {
    return jsonResponse(
      {
        ok: false,
        code: 'missing_config',
        error: 'Configuração do Supabase ausente no ambiente da Edge Function.',
      },
      500,
    );
  }

  const supabase = deps.createSupabaseClient(supabaseUrl, supabaseKey, authHeader);
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  const userId = userData?.user?.id;
  if (authError || !userId) {
    return jsonResponse(
      {
        ok: false,
        code: 'unauthorized',
        error: 'Sua sessão é inválida ou expirou. Entre novamente para continuar.',
      },
      401,
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ ok: false, code: 'invalid_input', error: 'Corpo da requisição inválido.' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, code: 'invalid_input', error: 'JSON inválido na requisição.' }, 400);
  }

  const rawMessage = typeof body['message'] === 'string' ? body['message'].trim() : '';
  if (!rawMessage || rawMessage.length > 4000) {
    return jsonResponse(
      {
        ok: false,
        code: 'invalid_input',
        error: 'Envie uma mensagem entre 1 e 4000 caracteres.',
      },
      400,
    );
  }

  const mode = typeof body['mode'] === 'string' && body['mode'].trim() ? body['mode'].trim().slice(0, 20) : 'geral';

  let conversationId: string | undefined;
  if (body['conversationId'] !== undefined && body['conversationId'] !== null && body['conversationId'] !== '') {
    if (typeof body['conversationId'] !== 'string' || !UUID_REGEX.test(body['conversationId'])) {
      return jsonResponse(
        { ok: false, code: 'invalid_input', error: 'Identificador de conversa inválido.' },
        400,
      );
    }
    conversationId = body['conversationId'];
  }

  const provider = (deps.getProvider ?? getAiProvider)(deps.env);
  if (!provider) {
    return jsonResponse(
      {
        ok: false,
        code: 'missing_config',
        ...(conversationId ? { conversationId } : {}),
        error:
          'A IA ainda não está configurada: adicione a variável secreta OPENAI_API_KEY na Edge Function do Supabase.',
      },
      503,
    );
  }

  let persisted = true;
  let turns: ChatTurn[] = [];

  if (!conversationId) {
    const { data: conv, error: convErr } = await supabase
      .from('conversations')
      .insert({ user_id: userId, mode, title: rawMessage.slice(0, 60) })
      .select('id')
      .single();

    if (convErr) {
      if (isMissingTableError(convErr)) {
        persisted = false;
      } else {
        console.error('Failed to create conversation', convErr);
        return jsonResponse(
          { ok: false, code: 'database_error', error: 'Não foi possível iniciar a conversa no banco de dados.' },
          500,
        );
      }
    } else if (conv?.id) {
      conversationId = conv.id;
    }
  }

  if (persisted && conversationId) {
    const { error: msgErr } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      user_id: userId,
      role: 'user',
      content: rawMessage,
    });

    if (msgErr) {
      if (isMissingTableError(msgErr)) {
        persisted = false;
      } else {
        console.error('Failed to store user message', msgErr);
        return jsonResponse(
          {
            ok: false,
            code: 'database_error',
            conversationId,
            error: 'Não foi possível salvar sua mensagem na conversa.',
          },
          500,
        );
      }
    }
  }

  if (persisted && conversationId) {
    const { data: historyRows, error: histErr } = await supabase
      .from('messages')
      .select('role, content')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (histErr) {
      console.error('Failed to load history', histErr);
      turns = [...sanitizeHistory(body['history']), { role: 'user', content: rawMessage }];
    } else {
      const rows = Array.isArray(historyRows) ? historyRows : [];
      turns = rows
        .slice()
        .reverse()
        .map((row: { role?: string; content?: string }) => ({
          role: row.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          content: String(row.content ?? ''),
        }));
      if (turns.length === 0) {
        turns = [{ role: 'user', content: rawMessage }];
      }
    }
  } else {
    const prior = sanitizeHistory(body['history']);
    turns = [...prior, { role: 'user', content: rawMessage }];
  }

  const aiResult = await provider.reply({
    instructions: instructionsFor(mode),
    turns,
  });

  if (!aiResult.ok) {
    return jsonResponse(
      {
        ok: false,
        code: aiResult.code,
        ...(conversationId ? { conversationId } : {}),
        error: aiResult.message,
      },
      aiResult.code === 'empty' ? 502 : 503,
    );
  }

  if (persisted && conversationId) {
    const { error: replyErr } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: aiResult.text,
    });
    if (replyErr) {
      console.error('Failed to store assistant reply', replyErr);
      persisted = false;
    } else {
      await supabase
        .from('conversations')
        .update({ updated_at: new Date().toISOString(), mode })
        .eq('id', conversationId);
    }
  }

  return jsonResponse(
    {
      ok: true,
      ...(conversationId ? { conversationId } : {}),
      reply: aiResult.text,
      provider: provider.name,
      persisted,
    },
    200,
  );
}
