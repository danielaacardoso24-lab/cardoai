import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardoProvider } from '@/components/cardo/app-context';
import { ChatScreen } from '@/routes/index';
import { getChatService, setChatService } from '@/lib/ai/chat-service';

vi.mock('@/components/cardo/use-session', () => ({
  useSession: () => ({
    session: { user: { id: 'user-1', email: 'teste@cardo.ai', user_metadata: { full_name: 'Ana' } } },
    loading: false,
  }),
}));

describe('Chat UI integration', () => {
  const originalService = getChatService();

  afterEach(() => {
    setChatService(originalService);
  });

  function renderChat() {
    const queryClient = new QueryClient();
    const rootRoute = createRootRoute();
    const indexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/',
      component: () => (
        <CardoProvider>
          <ChatScreen />
        </CardoProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([indexRoute]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  }

  it('shows loading state while waiting and renders real AI reply', async () => {
    let resolveReply!: (value: { ok: true; conversationId: string; reply: string }) => void;
    const sendPromise = new Promise<{ ok: true; conversationId: string; reply: string }>((resolve) => {
      resolveReply = resolve;
    });

    setChatService({
      id: 'mock-edge',
      sendMessage: vi.fn(() => sendPromise),
      listConversations: vi.fn(async () => ({ ok: true, conversations: [] })),
      getConversationMessages: vi.fn(async () => ({ ok: true, messages: [] })),
      deleteConversation: vi.fn(async () => ({ ok: true })),
    });

    renderChat();

    const textarea = await screen.findByPlaceholderText('Compartilhe uma ideia, faça uma pergunta...');
    const sendButton = screen.getByRole('button', { name: 'Enviar mensagem' });
    expect(sendButton).toBeDisabled();

    fireEvent.change(textarea, { target: { value: 'Explique fotossíntese em 2 frases.' } });
    expect(sendButton).toBeEnabled();
    fireEvent.click(sendButton);

    await screen.findByText('Cardo.AI está pensando');
    expect(screen.getByText('Explique fotossíntese em 2 frases.')).toBeInTheDocument();

    resolveReply({
      ok: true,
      conversationId: '11111111-1111-4111-8111-111111111111',
      reply: 'Fotossíntese é o processo pelo qual plantas convertem luz solar em energia química.',
    });

    await screen.findByText('Fotossíntese é o processo pelo qual plantas convertem luz solar em energia química.');
    await waitFor(() => {
      expect(screen.queryByText('Cardo.AI está pensando')).not.toBeInTheDocument();
    });
  });

  it('shows clear error banner when AI service returns missing_config error', async () => {
    setChatService({
      id: 'mock-edge-error',
      sendMessage: vi.fn(async () => ({
        ok: false as const,
        code: 'missing_config',
        error: 'A IA ainda não está configurada: adicione a variável secreta OPENAI_API_KEY na Edge Function do Supabase.',
      })),
      listConversations: vi.fn(async () => ({ ok: true, conversations: [] })),
      getConversationMessages: vi.fn(async () => ({ ok: true, messages: [] })),
      deleteConversation: vi.fn(async () => ({ ok: true })),
    });

    renderChat();

    const textarea = await screen.findByPlaceholderText('Compartilhe uma ideia, faça uma pergunta...');
    fireEvent.change(textarea, { target: { value: 'Oi Cardo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    await screen.findByRole('alert');
    expect(
      screen.getByText(
        'A IA ainda não está configurada: adicione a variável secreta OPENAI_API_KEY na Edge Function do Supabase.',
      ),
    ).toBeInTheDocument();
  });
});
