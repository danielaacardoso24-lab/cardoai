
import { createServerFn, createMiddleware } from '@tanstack/react-start';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getAiProvider, instructionsFor, type ChatTurn } from './ai/provider.server';

const attachSupabaseAuth = createMiddleware({ type: 'function' }).client(
  async ({ next }) => {
    const { data, error } = await supabase.auth.getSession();
    const token = data.session?.access_token;

    if (error || !token) {
      throw new Error('Sua sessão expirou. Entre novamente na sua conta.');
    }

    return next({
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  },
);

const authenticatedMiddleware = [
  attachSupabaseAuth,
  requireSupabaseAuth,
];

const chatInput = z.object({
  message: z.string().trim().min(1).max(4000),
  mode: z.string().max(20),
  conversationId: z.string().uuid().optional(),
});

export type CardoChatResult =
  | { ok: true; conversationId: string; reply: string }
  | { ok: false; conversationId?: string; error: string };

export const cardoChat = createServerFn({ method: 'POST' })
  .middleware(authenticatedMiddleware)
  .inputValidator((d: unknown) => chatInput.parse(d))
  .handler(async ({ data, context }): Promise<CardoChatResult> => {
    const { supabase, userId } = context;
    let conversationId = data.conversationId;

    if (conversationId) {
      const { data: existing, error } = await supabase
        .from('conversations')
        .select('id')
        .eq('id', conversationId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error || !existing) {
        return {
          ok: false,
          error: 'Conversa não encontrada ou sem permissão de acesso.',
        };
      }
    } else {
      const { data: conv, error } = await supabase
        .from('conversations')
        .insert({
          user_id: userId,
          mode: data.mode,
          title: data.message.slice(0, 60),
        })
        .select('id')
        .single();

      if (error || !conv) {
        console.error('Conversation creation failed:', error);
        return {
          ok: false,
          error: 'Não foi possível iniciar a conversa.',
        };
      }

      conversationId = conv.id;
    }

    const { error: insErr } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      user_id: userId,
      role: 'user',
      content: data.message,
    });

    if (insErr) {
      console.error('User message insert failed:', insErr);
      return {
        ok: false,
        conversationId,
        error: 'Não foi possível salvar sua mensagem.',
      };
    }

    const provider = getAiProvider();

    if (!provider) {
      return {
        ok: false,
        conversationId,
        error: 'A IA ainda não está configurada: falta a chave OPENAI_API_KEY.',
      };
    }

    const { data: history, error: historyError } = await supabase
      .from('messages')
      .select('role, content')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (historyError) {
      console.error('History loading failed:', historyError);
      return {
        ok: false,
        conversationId,
        error: 'Não foi possível carregar o histórico da conversa.',
      };
    }

    const turns: ChatTurn[] = (history ?? [])
      .reverse()
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      }));

    const result = await provider.reply({
      instructions: instructionsFor(data.mode),
      turns,
    });

    if (!result.ok) {
      return {
        ok: false,
        conversationId,
        error: result.message,
      };
    }

    const { error: replyError } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: result.text,
    });

    if (replyError) {
      console.error('Assistant message insert failed:', replyError);
      return {
        ok: false,
        conversationId,
        error: 'A resposta foi gerada, mas não foi possível salvá-la.',
      };
    }

    await supabase
      .from('conversations')
      .update({
        updated_at: new Date().toISOString(),
        mode: data.mode,
      })
      .eq('id', conversationId)
      .eq('user_id', userId);

    return {
      ok: true,
      conversationId,
      reply: result.text,
    };
  });

export const listConversations = createServerFn({ method: 'GET' })
  .middleware(authenticatedMiddleware)
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from('conversations')
      .select('id, title, mode, updated_at')
      .order('updated_at', { ascending: false })
      .limit(100);

    if (error) {
      console.error('Conversation listing failed:', error);
      return [];
    }

    return data ?? [];
  });

export const getConversationMessages = createServerFn({ method: 'GET' })
  .middleware(authenticatedMiddleware)
  .inputValidator((d: unknown) =>
    z.object({ conversationId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from('messages')
      .select('id, role, content')
      .eq('conversation_id', data.conversationId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Message loading failed:', error);
      return [];
    }

    return (rows ?? []).map((r) => ({
      id: r.id,
      role: r.role === 'assistant' ? 'assistant' as const : 'user' as const,
      content: r.content,
    }));
  });

export const deleteConversation = createServerFn({ method: 'POST' })
  .middleware(authenticatedMiddleware)
  .inputValidator((d: unknown) =>
    z.object({ conversationId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from('conversations')
      .delete()
      .eq('id', data.conversationId)
      .eq('user_id', context.userId);

    if (error) {
      console.error('Conversation deletion failed:', error);
    }

    return { ok: !error };
  });
