import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { useState, useEffect, type ReactNode } from 'react';
import {
  Plus,
  MessageSquare,
  Layers2,
  History,
  Settings2,
  ArrowUpRight,
  PanelLeftClose,
  Menu,
  X,
  Sparkles,
  ChevronDown,
  Check,
  Sun,
  Moon,
} from 'lucide-react';
import { Brand, BrandSymbol } from './brand';
import { useCardo, modes, type ModeId } from './app-context';
import { useSession } from './use-session';
import { cardoChatService, type ConversationSummary } from '../../lib/ai/chat-service';

const navigation = [
  { to: '/', label: 'Conversar', icon: MessageSquare },
  { to: '/modos', label: 'Modos de IA', icon: Layers2 },
  { to: '/historico', label: 'Histórico', icon: History },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    mode,
    setMode,
    dark,
    setDark,
    setDraft,
    setPreview,
    notice,
    setNotice,
    setMessages,
    conversationId,
    setConversationId,
    historyVersion,
  } = useCardo();
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [recent, setRecent] = useState<ConversationSummary[]>([]);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    setOpen(false);
    setModeOpen(false);
  }, [pathname]);

  const userId = session?.user?.id;

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setRecent([]);
      return;
    }
    void cardoChatService.listConversations().then((res) => {
      if (!cancelled && res.ok) {
        setRecent(res.conversations.slice(0, 5));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, historyVersion]);

  async function openRecentConversation(conv: ConversationSummary) {
    const res = await cardoChatService.getConversationMessages(conv.id);
    if (!res.ok) {
      setNotice(res.error ?? 'Não foi possível abrir esta conversa.');
      return;
    }
    const validMode = modes.find((m) => m.id === conv.mode)?.id as ModeId | undefined;
    if (validMode) setMode(validMode);
    setConversationId(conv.id);
    setMessages(res.messages);
    setDraft('');
    setOpen(false);
    void navigate({ to: '/' });
  }

  const selected = modes.find((m) => m.id === mode) ?? modes[0];
  const metadataName = session?.user?.user_metadata?.['full_name'];
  const displayName =
    typeof metadataName === 'string' && metadataName.trim()
      ? metadataName.trim()
      : session?.user?.email?.split('@')[0] ?? 'Visitante';
  const displaySub = session?.user?.email ?? 'Conheça o Cardo.AI';
  const avatarInitial = displayName.slice(0, 1).toUpperCase() || 'V';

  return (
    <div className="app-layout">
      {open && (
        <button className="sidebar-backdrop" aria-label="Fechar navegação" onClick={() => setOpen(false)} />
      )}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <Link to="/" aria-label="Cardo.AI — início">
            <Brand />
          </Link>
          <button
            className="icon-button sidebar-close"
            aria-label="Recolher navegação"
            onClick={() => setOpen(false)}
          >
            <PanelLeftClose size={18} />
          </button>
        </div>
        <Link
          to="/"
          className="new-chat"
          onClick={() => {
            setDraft('');
            setPreview('');
            setMessages([]);
            setConversationId(null);
            setNotice('Uma nova conversa está pronta.');
          }}
        >
          <Plus size={19} />
          Nova conversa
          <span className="key-hint">↗</span>
        </Link>
        <div className="nav-caption">SEU ESPAÇO</div>
        <nav aria-label="Navegação principal">
          {navigation.map((item) => (
            <Link key={item.to} to={item.to} className={`nav-item ${pathname === item.to ? 'active' : ''}`}>
              <item.icon size={19} />
              {item.label}
              {pathname === item.to && <span className="active-dot" />}
            </Link>
          ))}
        </nav>
        <div className="recent-heading">
          <span>CONVERSAS RECENTES</span>
          <History size={14} />
        </div>
        {recent.length > 0 ? (
          <div style={{ marginTop: 10 }}>
            {recent.map((conv) => (
              <button
                key={conv.id}
                type="button"
                className={`nav-item ${conversationId === conv.id && pathname === '/' ? 'active' : ''}`}
                style={{ width: '100%', border: 'none', background: 'transparent', textAlign: 'left' }}
                onClick={() => void openRecentConversation(conv)}
              >
                <MessageSquare size={16} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {conv.title || 'Nova conversa'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="sidebar-empty">
            <MessageSquare size={19} />
            <p>Suas ideias começam aqui.</p>
            <span>Suas conversas aparecerão neste espaço.</span>
          </div>
        )}
        <div className="sidebar-bottom">
          <div className="possibility-card">
            <span className="little-spark">
              <Sparkles size={17} />
            </span>
            <h3>Mais espaço para pensar.</h3>
            <p>
              Uma inteligência para cada
              <br />
              possibilidade.
            </p>
            <Link to="/modos">
              Explore os modos <ArrowUpRight size={15} />
            </Link>
          </div>
          <Link to="/configuracoes" className="nav-item settings-link">
            <Settings2 size={18} />
            Configurações
          </Link>
          <Link to="/perfil" className="profile-link">
            <span className="avatar">{avatarInitial}</span>
            <span>
              <strong>{displayName}</strong>
              <small>{displaySub}</small>
            </span>
            <ChevronDown size={16} />
          </Link>
        </div>
      </aside>
      <div className="workspace">
        <header className="workspace-header">
          <div className="header-left">
            <button className="icon-button mobile-menu" aria-label="Abrir navegação" onClick={() => setOpen(true)}>
              <Menu size={21} />
            </button>
            <div className="mode-select-wrap">
              <button className="mode-select" onClick={() => setModeOpen(!modeOpen)} aria-expanded={modeOpen}>
                <selected.icon size={17} />
                {selected.name}
                <ChevronDown size={15} />
              </button>
              {modeOpen && (
                <div className="mode-menu">
                  {modes.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setMode(m.id);
                        setModeOpen(false);
                      }}
                    >
                      <m.icon size={17} />
                      {m.name}
                      {m.id === mode && <Check size={15} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="header-divider" />
            <span className="header-tagline">Sua inteligência. Sem limites.</span>
          </div>
          <div className="header-right">
            <span className="preview-badge">
              <span />
              {session ? 'IA conectada' : 'Entre para conversar'}
            </span>
            {ready && (
              <button
                data-testid="theme-control"
                className="icon-button"
                aria-label={dark ? 'Ativar tema claro' : 'Ativar tema escuro'}
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun size={19} /> : <Moon size={19} />}
              </button>
            )}
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
      {notice && (
        <div className="notice" role="status">
          <BrandSymbol />
          <span>{notice}</span>
          <button className="icon-button" aria-label="Fechar aviso" onClick={() => setNotice('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
