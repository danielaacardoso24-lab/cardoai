import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Paperclip,
  Mic,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  Compass,
  PenLine,
  BookOpen,
  X,
} from 'lucide-react';
import { BrandSymbol } from '../components/cardo/brand';
import { modes, useCardo } from '../components/cardo/app-context';
import { useSession } from '../components/cardo/use-session';
import { cardoChatService } from '../lib/ai/chat-service';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Cardo.AI — Sua inteligência. Sem limites.' },
      { name: 'description', content: 'Um espaço para pensar, aprender e criar. Converse com o Cardo.AI.' },
      { property: 'og:title', content: 'Cardo.AI' },
      { property: 'og:description', content: 'Sua inteligência. Sem limites.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: ChatScreen,
});

export function ChatScreen() {
  const {
    mode,
    setMode,
    draft,
    setDraft,
    setNotice,
    messages,
    setMessages,
    conversationId,
    setConversationId,
    refreshHistory,
  } = useCardo();
  const { session, loading: sessionLoading } = useSession();
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, thinking]);

  const selected = modes.find((m) => m.id === mode) ?? modes[0];
  const suggestions = [
    {
      icon: Compass,
      color: 'blue',
      title: 'Organize suas ideias',
      text: 'Encontre clareza para o seu dia.',
      prompt: 'Me ajude a organizar minhas ideias e definir prioridades para o meu dia.',
    },
    {
      icon: PenLine,
      color: 'pink',
      title: 'Crie algo novo',
      text: 'Uma ideia pode mudar tudo.',
      prompt: 'Me ajude a criar ideias originais para um novo projeto.',
    },
    {
      icon: BookOpen,
      color: 'sage',
      title: 'Aprenda com leveza',
      text: 'Simplifique o que parece complexo.',
      prompt: 'Me ajude a aprender um assunto novo com explicações simples.',
    },
  ];

  async function submit() {
    const text = draft.trim();
    if (!text || thinking) return;
    if (!session) {
      setError('Entre na sua conta para conversar com o Cardo.AI.');
      return;
    }

    const optimisticId = `local-${messages.length}-${Date.now()}`;
    const priorHistory = messages.slice(-19).map((m) => ({ role: m.role, content: m.content }));

    setError('');
    setDraft('');
    setThinking(true);
    setMessages((prev) => [...prev, { id: optimisticId, role: 'user', content: text }]);

    try {
      const res = await cardoChatService.sendMessage({
        message: text,
        mode,
        ...(conversationId ? { conversationId } : {}),
        ...(priorHistory.length > 0 ? { history: priorHistory } : {}),
      });

      if (res.conversationId) {
        setConversationId(res.conversationId);
      }

      if (res.ok) {
        setMessages((prev) => [
          ...prev,
          { id: `reply-${prev.length}-${Date.now()}`, role: 'assistant', content: res.reply },
        ]);
        refreshHistory();
      } else {
        if (!res.conversationId) {
          setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
          setDraft(text);
        }
        setError(res.error);
      }
    } catch (e) {
      console.error(e);
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setDraft(text);
      setError('Não foi possível enviar sua mensagem. Verifique sua conexão e tente novamente.');
    } finally {
      setThinking(false);
    }
  }

  const hasThread = messages.length > 0;

  return (
    <div className="chat-page">
      {!hasThread ? (
        <div className="chat-welcome">
          <div className="intro-symbol">
            <BrandSymbol large />
            <span className="floating-spark">
              <Sparkles size={17} />
            </span>
          </div>
          <div className="eyebrow">
            <span />
            UM NOVO ESPAÇO PARA SUAS IDEIAS
          </div>
          <h1>
            O que vamos descobrir <span>hoje?</span>
          </h1>
          <p className="welcome-description">
            Pense, aprenda, crie. Estou aqui para ajudar você a ir além.
            <br />
            Grandes possibilidades começam com uma boa conversa.
          </p>
          <div className="suggestion-grid">
            {suggestions.map((s) => (
              <button key={s.title} className="suggestion-card" onClick={() => setDraft(s.prompt)}>
                <span className={`mode-icon ${s.color}`}>
                  <s.icon size={21} />
                </span>
                <ArrowUpRight className="suggestion-arrow" size={17} />
                <strong>{s.title}</strong>
                <span>{s.text}</span>
              </button>
            ))}
          </div>
          <div className="modes-heading">
            <span>Uma inteligência. Diferentes possibilidades.</span>
            <Link to="/modos">
              Conheça os modos <ChevronRight size={14} />
            </Link>
          </div>
          <div className="mode-chips">
            {modes.map((m) => (
              <button
                key={m.id}
                className={`mode-chip ${mode === m.id ? 'selected' : ''}`}
                onClick={() => setMode(m.id)}
                aria-pressed={mode === m.id}
              >
                <m.icon size={16} />
                {m.short}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="chat-thread" aria-live="polite">
          {messages.map((m) => (
            <div key={m.id} className={`chat-bubble ${m.role}`}>
              {m.role === 'assistant' && (
                <div className="bubble-label">
                  <BrandSymbol />
                  Cardo.AI
                </div>
              )}
              {m.content}
            </div>
          ))}
          {thinking && (
            <div className="chat-bubble assistant" role="status">
              <div className="bubble-label">
                <BrandSymbol />
                Cardo.AI está pensando
              </div>
              <span className="thinking" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}

      <div className="composer-area">
        {error && (
          <div className="draft-preview chat-error" role="alert">
            <div>
              <strong>Não deu certo</strong>
              <p>{error}</p>
              {!session && !sessionLoading && (
                <Link className="text-button" to="/entrar">
                  Entrar na conta <ArrowUpRight size={15} />
                </Link>
              )}
            </div>
            <button className="icon-button" aria-label="Fechar aviso" onClick={() => setError('')}>
              <X size={17} />
            </button>
          </div>
        )}
        {!session && !sessionLoading && !error && (
          <div className="draft-preview">
            <div>
              <strong>Entre para conversar</strong>
              <small>
                As respostas vêm de um modelo real de IA e suas conversas ficam salvas só para você.{' '}
                <Link to="/entrar">Entrar</Link> ou <Link to="/cadastro">criar conta</Link>.
              </small>
            </div>
          </div>
        )}
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label className="sr-only" htmlFor="message">
            Sua mensagem
          </label>
          <textarea
            id="message"
            placeholder="Compartilhe uma ideia, faça uma pergunta..."
            value={draft}
            maxLength={4000}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
            rows={2}
          />
          <div className="composer-bottom">
            <div className="composer-tools">
              <button
                type="button"
                className="icon-button"
                aria-label="Anexar arquivo"
                onClick={() =>
                  setNotice('Análise de arquivos está prevista para uma etapa futura. Nenhum arquivo foi enviado.')
                }
              >
                <Paperclip size={19} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Mensagem de voz"
                onClick={() =>
                  setNotice('Conversas por voz estão previstas para uma etapa futura. O microfone não foi ativado.')
                }
              >
                <Mic size={19} />
              </button>
              <span className="composer-divider" />
              <span className="composer-mode">
                <selected.icon size={14} />
                {selected.name}
              </span>
            </div>
            <button
              type="submit"
              className="send-button"
              disabled={!draft.trim() || thinking}
              aria-label="Enviar mensagem"
            >
              <ArrowUp size={21} />
            </button>
          </div>
        </form>
        <p className="composer-disclaimer">
          <ShieldCheck size={13} />
          Respostas geradas por IA podem conter erros. Revise informações importantes.
        </p>
        <div className="chat-footer">
          <span>Feito para pensar com você.</span>
          <span>
            Cardo.AI <span className="footer-dot">·</span> Sua inteligência. Sem limites.
          </span>
        </div>
      </div>
    </div>
  );
}
