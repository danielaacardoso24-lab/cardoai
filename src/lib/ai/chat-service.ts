
import {
  cardoChat,
  listConversations,
  getConversationMessages,
  deleteConversation,
} from '../cardo-chat.functions';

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
  | {
      ok: true;
      conversationId?: string;
      reply: string;
      persisted?: boolean;
    }
  | {
      ok: false;
      conversationId?: string;
      code?: string;
      error: string;
    };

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

export interface ChatServiceProvider {
  readonly id: string;
  sendMessage(input: SendChatInput): Promise<CardoChatResult>;
  listConversations(): Promise<ListConversationsResult>;
  getConversationMessages(conversationId: string): Promise<GetMessagesResult>;
  deleteConversation(conversationId: string): Promise<DeleteConversationResult>;
}

export function createSupabaseEdgeChatService(): ChatServiceProvider {
  return {
    id: 'tanstack-server-openai',

    async sendMessage(input): Promise<CardoChatResult> {
      const trimmed = input.message.trim();

      if (!trimmed) {
        return {
          ok: false,
          code: 'invalid_input',
          error: 'Digite uma mensagem antes de enviar.',
        };
      }

      try {
        const result = await cardoChat({
          data: {
            message: trimmed,
            mode: input.mode,
            ...(input.conversationId
              ? { conversationId: input.conversationId }
              : {}),
          },
        });

        if (!result.ok) {
          return {
            ok: false,
            ...(result.conversationId
              ? { conversationId: result.conversationId }
              : {}),
            code: 'unavailable',
            error: result.error,
          };
        }

        return {
          ok: true,
          conversationId: result.conversationId,
          reply: result.reply,
          persisted: true,
        };
      } catch (error) {
        console.error('Cardo.AI server function failed:', error);

        return {
          ok: false,
          code: 'unavailable',
          error:
            error instanceof Error
              ? error.message
              : 'Não foi possível enviar sua mensagem. Tente novamente.',
        };
      }
    },

    async listConversations(): Promise<ListConversationsResult> {
      try {
        const conversations = await listConversations();

        return {
          ok: true,
          conversations: conversations as ConversationSummary[],
        };
      } catch (error) {
        console.error('Conversation listing failed:', error);

        return {
          ok: false,
          conversations: [],
          error: 'Não foi possível carregar o histórico de conversas.',
        };
      }
    },

    async getConversationMessages(
      conversationId: string,
    ): Promise<GetMessagesResult> {
      try {
        const messages = await getConversationMessages({
          data: { conversationId },
        });

        return {
          ok: true,
          messages: messages as ChatMessageItem[],
        };
      } catch (error) {
        console.error('Message loading failed:', error);

        return {
          ok: false,
          messages: [],
          error: 'Não foi possível carregar as mensagens desta conversa.',
        };
      }
    },

    async deleteConversation(
      conversationId: string,
    ): Promise<DeleteConversationResult> {
      try {
        const result = await deleteConversation({
          data: { conversationId },
        });

        return result.ok
          ? { ok: true }
          : {
              ok: false,
              error: 'Não foi possível excluir a conversa.',
            };
      } catch (error) {
        console.error('Conversation deletion failed:', error);

        return {
          ok: false,
          error: 'Erro ao excluir a conversa.',
        };
      }
    },
  };
}

let activeChatService: ChatServiceProvider =
  createSupabaseEdgeChatService();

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
  getConversationMessages: (id) =>
    activeChatService.getConversationMessages(id),
  deleteConversation: (id) =>
    activeChatService.deleteConversation(id),
};
