import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export type ChatRole = 'user' | 'assistant';

export interface ChatTurnInput {
  role: ChatRole;
  content: string;
}

export interface ChatMessageItem {
  id: string;
  role: ChatRole;
  content: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  mode: string;
  updated_at: string;
}

export interface SendChatInput {
  message: string;
  mode: string;
  conversationId?: string;
  history?: ChatTurnInput[];
}

export type CardoChatResult =
  | { ok: true; conversationId?: string; reply: string; persisted?: boolean }
  | { ok: false; conversationId?: string; code?: string; error: string };

export interface ListConversationsResult {
  ok: boolean;
  conversations: ConversationSummary[];
  error?: string;
}

export interface GetMessagesResult {
  ok: boolean;
  messages: ChatMessageItem[];
  error?: string;
}

export interface DeleteConversationResult {
  ok: boolean;
  error?: string;
}

/**
 * Provider-agnostic chat transport/service contract.
 * Swap AI backends or providers by implementing this interface and replacing
 * the active service instance via createChatService().
 */
export interface ChatServiceProvider {
  readonly id: string;
  sendMessage(input: SendChatInput): Promise<CardoChatResult>;
  listConversations(): Promise<ListConversationsResult>;
  getConversationMessages(conversationId: string): Promise<GetMessagesResult>;
  deleteConversation(conversationId: string): Promise<DeleteConversationResult>;
}

type EdgeErrorPayload = {
  error?: string;
  code?: string;
  conversationId?: string;
};

async function extractEdgeError(error: unknown): Promise<{ status?: number; payload?: EdgeErrorPayload }> {
  if (!error || typeof error !== 'object') return {};
  const context = (error as { context?: unknown }).context;
  if (context && typeof Response !== 'undefined' && context instanceof Response) {
    const status = context.status;
    try {
      const payload = (await context.clone().json()) as EdgeErrorPayload;
      return { status, payload };
    } catch {
      return { status };
    }
  }
  return {};
}

export function createSupabaseEdgeChatService(
  client: Pick<SupabaseClient, 'auth' | 'functions' | 'from'> = supabase,
): ChatServiceProvider {
  return {
    id: 'supabase-edge-openai',

    async sendMessage(input: SendChatInput): Promise<CardoChatResult> {
      const trimmed = input.message.trim();
      if (!trimmed) {
        return { ok: false, code: 'invalid_input', error: 'Digite uma mensagem antes de enviar.' };
      }

      const { data: sessionData } = await client.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        return {
          ok: false,
          code: 'unauthorized',
          error: 'Entre na sua conta para conversar com o Cardo.AI.',
        };
      }

      try {
        const { data, error } = await client.functions.invoke('cardo-chat', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: {
            message: trimmed,
            mode: input.mode,
            ...(input.conversationId ? { conversationId: input.conversationId } : {}),
            ...(input.history && input.history.length > 0 ? { history: input.history } : {}),
          },
        });

        if (error) {
          const { status, payload } = await extractEdgeError(error);
          if (payload?.error) {
            return {
              ok: false,
              ...(payload.conversationId ? { conversationId: payload.conversationId } : {}),
              ...(payload.code ? { code: payload.code } : {}),
              error: payload.error,
            };
          }
          if (status === 404) {
            return {
              ok: false,
              code: 'missing_config',
              error:
                'A Edge Function "cardo-chat" ainda não foi publicada no Supabase. Publique a função e configure a variável OPENAI_API_KEY.',
            };
          }
          if (status === 401) {
            return {
              ok: false,
              code: 'unauthorized',
              error: 'Sua sessão expirou ou é inválida. Entre novamente para continuar.',
            };
          }
          return {
            ok: false,
            code: 'unavailable',
            error:
              'Não foi possível se comunicar com a Edge Function "cardo-chat". Verifique se ela está publicada e se OPENAI_API_KEY está configurada no Supabase.',
          };
        }

        if (!data || typeof data !== 'object') {
          return {
            ok: false,
            code: 'unavailable',
            error: 'O servidor de IA retornou uma resposta inválida.',
          };
        }

        const result = data as {
          ok?: boolean;
          reply?: string;
          conversationId?: string;
          persisted?: boolean;
          code?: string;
          error?: string;
        };

        if (!result.ok || typeof result.reply !== 'string' || !result.reply.trim()) {
          return {
            ok: false,
            ...(result.conversationId ? { conversationId: result.conversationId } : {}),
            ...(result.code ? { code: result.code } : {}),
            error: result.error ?? 'A IA não retornou uma resposta válida.',
          };
        }

        return {
          ok: true,
          ...(result.conversationId ? { conversationId: result.conversationId } : {}),
          reply: result.reply,
          ...(typeof result.persisted === 'boolean' ? { persisted: result.persisted } : {}),
        };
      } catch (err) {
        console.error('Failed to invoke cardo-chat Edge Function', err);
        return {
          ok: false,
          code: 'unavailable',
          error: 'Não foi possível enviar sua mensagem. Verifique sua conexão e tente novamente.',
        };
      }
    },

    async listConversations(): Promise<ListConversationsResult> {
      try {
        const { data: sessionData } = await client.auth.getSession();
        if (!sessionData.session) {
          return { ok: true, conversations: [] };
        }

        const { data, error } = await client
          .from('conversations')
          .select('id, title, mode, updated_at')
          .order('updated_at', { ascending: false })
          .limit(100);

        if (error) {
          console.error('Failed to list conversations', error);
          return {
            ok: false,
            conversations: [],
            error: 'Não foi possível carregar o histórico de conversas do banco de dados.',
          };
        }

        const conversations: ConversationSummary[] = Array.isArray(data)
          ? data.map((row) => ({
              id: String(row['id'] ?? ''),
              title: String(row['title'] ?? 'Nova conversa'),
              mode: String(row['mode'] ?? 'geral'),
              updated_at: String(row['updated_at'] ?? ''),
            }))
          : [];

        return { ok: true, conversations };
      } catch (err) {
        console.error('Failed to list conversations', err);
        return {
          ok: false,
          conversations: [],
          error: 'Erro de conexão ao buscar histórico de conversas.',
        };
      }
    },

    async getConversationMessages(conversationId: string): Promise<GetMessagesResult> {
      try {
        const { data, error } = await client
          .from('messages')
          .select('id, role, content')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: true });

        if (error) {
          console.error('Failed to load conversation messages', error);
          return {
            ok: false,
            messages: [],
            error: 'Não foi possível carregar as mensagens desta conversa.',
          };
        }

        const messages: ChatMessageItem[] = Array.isArray(data)
          ? data.map((row) => ({
              id: String(row['id'] ?? ''),
              role: row['role'] === 'assistant' ? 'assistant' : 'user',
              content: String(row['content'] ?? ''),
            }))
          : [];

        return { ok: true, messages };
      } catch (err) {
        console.error('Failed to load conversation messages', err);
        return {
          ok: false,
          messages: [],
          error: 'Erro de conexão ao carregar mensagens da conversa.',
        };
      }
    },

    async deleteConversation(conversationId: string): Promise<DeleteConversationResult> {
      try {
        const { error } = await client.from('conversations').delete().eq('id', conversationId);
        if (error) {
          console.error('Failed to delete conversation', error);
          return { ok: false, error: 'Não foi possível excluir a conversa.' };
        }
        return { ok: true };
      } catch (err) {
        console.error('Failed to delete conversation', err);
        return { ok: false, error: 'Erro ao excluir a conversa.' };
      }
    },
  };
}

let activeChatService: ChatServiceProvider = createSupabaseEdgeChatService();

export function getChatService(): ChatServiceProvider {
  return activeChatService;
}

export function setChatService(service: ChatServiceProvider): void {
  activeChatService = service;
}

export const cardoChatService: ChatServiceProvider = {
  get id() {
    return activeChatService.id;
  },
  sendMessage: (input) => activeChatService.sendMessage(input),
  listConversations: () => activeChatService.listConversations(),
  getConversationMessages: (id) => activeChatService.getConversationMessages(id),
  deleteConversation: (id) => activeChatService.deleteConversation(id),
};
