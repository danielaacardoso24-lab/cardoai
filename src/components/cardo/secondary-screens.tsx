import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowRight,
  Search,
  History,
  ShieldCheck,
  Sun,
  Moon,
  UserRound,
  Mail,
  ChevronRight,
  Sparkles,
  ArrowUpRight,
  Check,
  MessageSquare,
  Trash2,
  LogOut,
} from 'lucide-react';
import { modes, useCardo, type ModeId } from './app-context';
import { useSession } from './use-session';
import { validateRegistrationPassword } from '../../lib/account-validation';
import { cardoChatService, type ConversationSummary } from '../../lib/ai/chat-service';
import { supabase } from '@/integrations/supabase/client';
import { Brand, BrandSymbol } from './brand';

export function PageHeading({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="page-heading">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{text}</p>
    </div>
  );
}

export function ModesScreen() {
  const { mode, setMode } = useCardo();
  const navigate = useNavigate();

  return (
    <div className="secondary-page">
      <PageHeading
        eyebrow="DO SEU JEITO"
        title="Uma inteligência para cada momento."
        text="Escolha como quer pensar. O Cardo se adapta a você."
      />
      <div className="mode-cards">
        {modes.map((m) => (
          <article className={`mode-card ${mode === m.id ? 'mode-card-selected' : ''}`} key={m.id}>
            <span className={`mode-icon ${m.color}`}>
              <m.icon size={25} />
            </span>
            {mode === m.id && (
              <span className="chosen-tag">
                <Check size={12} />
                Selecionado
              </span>
            )}
            <h2>{m.name}</h2>
            <p>{m.description}</p>
            <blockquote>“{m.prompt}”</blockquote>
            <button
              className="text-button"
              onClick={() => {
                setMode(m.id);
                void navigate({ to: '/' });
              }}
            >
              Conversar neste modo <ArrowUpRight size={17} />
            </button>
          </article>
        ))}
      </div>
      <p className="quiet-note">
        Cada modo ajusta automaticamente as instruções enviadas para o modelo de inteligência artificial.
      </p>
    </div>
  );
}

export function HistoryScreen() {
  const [query, setQuery] = useState('');
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { session, loading: sessionLoading } = useSession();
  const { setMessages, setConversationId, setMode, setDraft, setNotice, historyVersion, refreshHistory } = useCardo();
  const navigate = useNavigate();

  const userId = session?.user?.id;

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setConversations([]);
      setError('');
      return;
    }
    setLoading(true);
    void cardoChatService.listConversations().then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (res.ok) {
        setConversations(res.conversations);
        setError('');
      } else {
        setError(res.error ?? 'Não foi possível carregar o histórico.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, historyVersion]);

  async function openConversation(conv: ConversationSummary) {
    const res = await cardoChatService.getConversationMessages(conv.id);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível abrir esta conversa.');
      return;
    }
    const validMode = modes.find((m) => m.id === conv.mode)?.id as ModeId | undefined;
    if (validMode) setMode(validMode);
    setConversationId(conv.id);
    setMessages(res.messages);
    setDraft('');
    void navigate({ to: '/' });
  }

  async function handleDelete(id: string) {
    const res = await cardoChatService.deleteConversation(id);
    if (!res.ok) {
      setNotice(res.error ?? 'Não foi possível excluir a conversa.');
      return;
    }
    setConversations((prev) => prev.filter((c) => c.id !== id));
    refreshHistory();
    setNotice('Conversa excluída.');
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? conversations.filter((c) => c.title.toLowerCase().includes(normalizedQuery))
    : conversations;

  return (
    <div className="secondary-page">
      <PageHeading
        eyebrow="SUAS DESCOBERTAS"
        title="Cada conversa, uma possibilidade."
        text="Volte às suas ideias e continue de onde parou."
      />
      <div className="search-field">
        <Search size={18} />
        <input
          aria-label="Buscar conversas"
          placeholder="Buscar nas suas conversas..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error && (
        <div className="draft-preview chat-error" style={{ marginTop: 20 }} role="alert">
          <div>
            <strong>Não foi possível carregar o histórico</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {!session && !sessionLoading ? (
        <div className="empty-panel">
          <span className="mode-icon lavender">
            <History size={29} />
          </span>
          <h2>Entre para ver suas conversas</h2>
          <p>Seu histórico de mensagens fica salvo com segurança na sua conta.</p>
          <Link className="primary-button" to="/entrar">
            Entrar na conta <ArrowRight size={17} />
          </Link>
        </div>
      ) : loading ? (
        <div className="empty-panel">
          <span className="mode-icon lavender">
            <History size={29} />
          </span>
          <h2>Carregando suas conversas...</h2>
          <p>Buscando seu histórico salvo no banco de dados.</p>
        </div>
      ) : filtered.length > 0 ? (
        <div className="history-list">
          {filtered.map((conv) => {
            const convMode = modes.find((m) => m.id === conv.mode) ?? modes[0];
            const dateLabel = conv.updated_at
              ? new Date(conv.updated_at).toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            return (
              <div key={conv.id} className="history-item">
                <button
                  type="button"
                  onClick={() => void openConversation(conv)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 13,
                    flex: 1,
                    minWidth: 0,
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    color: 'inherit',
                    padding: 0,
                  }}
                >
                  <span className={`mode-icon ${convMode.color}`}>
                    <MessageSquare size={18} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <strong>{conv.title || 'Nova conversa'}</strong>
                    <small>
                      {convMode.name}
                      {dateLabel ? ` · ${dateLabel}` : ''}
                    </small>
                  </div>
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Excluir conversa ${conv.title}`}
                  onClick={() => void handleDelete(conv.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty-panel">
          <span className="mode-icon lavender">
            <History size={29} />
          </span>
          <h2>{query ? 'Nenhuma conversa encontrada' : 'Sua história começa com uma conversa'}</h2>
          <p>
            {query
              ? `Não há conversas para “${query}”.`
              : 'Envie sua primeira mensagem para iniciar uma conversa salva no histórico.'}
          </p>
          <Link className="primary-button" to="/">
            Comece a explorar <ArrowRight size={17} />
          </Link>
        </div>
      )}

      <div className="info-strip" style={{ marginTop: 24 }}>
        <ShieldCheck size={18} />
        <span>Suas conversas ficam associadas exclusivamente à sua conta autenticada no Supabase.</span>
      </div>
    </div>
  );
}

export function ProfileScreen() {
  const { dark, setDark, setNotice, setMessages, setConversationId } = useCardo();
  const { session } = useSession();
  const navigate = useNavigate();

  const metadataName = session?.user?.user_metadata?.['full_name'];
  const displayName =
    typeof metadataName === 'string' && metadataName.trim()
      ? metadataName.trim()
      : session?.user?.email?.split('@')[0] ?? 'Visitante';

  async function handleSignOut() {
    await supabase.auth.signOut();
    setMessages([]);
    setConversationId(null);
    setNotice('Você saiu da sua conta.');
    void navigate({ to: '/' });
  }

  return (
    <div className="secondary-page narrow-page">
      <PageHeading
        eyebrow="SEU ESPAÇO"
        title="Bom ter você por aqui."
        text="Um assistente que acompanha o seu jeito de pensar."
      />
      <div className="profile-card">
        <span className="large-avatar">
          <UserRound size={32} />
        </span>
        <h2>{session ? displayName : 'Visitante'}</h2>
        <p>{session ? session.user.email : 'Entre para salvar suas conversas e conversar com a IA.'}</p>
        {session ? (
          <button type="button" className="secondary-button" onClick={() => void handleSignOut()}>
            <LogOut size={16} />
            Sair da conta
          </button>
        ) : (
          <>
            <Link to="/cadastro" className="primary-button">
              Criar conta <ArrowRight size={17} />
            </Link>
            <Link to="/entrar" className="text-button">
              Já tem uma conta? Entrar
            </Link>
          </>
        )}
      </div>
      <div className="settings-group">
        <h2>Preferências</h2>
        <SettingRow icon={<Sun size={19} />} title="Aparência" description={dark ? 'Tema escuro' : 'Tema claro'}>
          <button className="small-button" onClick={() => setDark(!dark)}>
            Alterar tema
          </button>
        </SettingRow>
        <SettingRow icon={<Mail size={19} />} title="Idioma" description="Português (Brasil)">
          <span className="small-label">pt-BR</span>
        </SettingRow>
        <SettingRow
          icon={<ShieldCheck size={19} />}
          title="Sua conta"
          description={session ? 'Conta autenticada via Supabase Auth' : 'Nenhuma conta conectada'}
        >
          {session ? (
            <button className="text-button" onClick={() => void handleSignOut()}>
              Sair <ChevronRight size={15} />
            </button>
          ) : (
            <Link className="text-button" to="/entrar">
              Entrar <ChevronRight size={15} />
            </Link>
          )}
        </SettingRow>
      </div>
    </div>
  );
}

function SettingRow({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="setting-row">
      <span className="setting-icon">{icon}</span>
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <div className="setting-action">{children}</div>
    </div>
  );
}

export function SettingsScreen() {
  const { dark, setDark } = useCardo();

  return (
    <div className="secondary-page narrow-page">
      <PageHeading
        eyebrow="DO SEU JEITO"
        title="Pequenos ajustes. Seu espaço."
        text="Deixe o Cardo.AI mais confortável para você."
      />
      <div className="settings-group">
        <h2>Aparência</h2>
        <div className="theme-options">
          <button
            className={!dark ? 'theme-option selected' : 'theme-option'}
            onClick={() => setDark(false)}
            aria-pressed={!dark}
          >
            <Sun size={24} />
            <span>Claro</span>
            {!dark && <Check size={17} />}
          </button>
          <button
            className={dark ? 'theme-option selected' : 'theme-option'}
            onClick={() => setDark(true)}
            aria-pressed={dark}
          >
            <Moon size={24} />
            <span>Escuro</span>
            {dark && <Check size={17} />}
          </button>
        </div>
      </div>
      <div className="settings-group">
        <h2>Privacidade e conversas</h2>
        <SettingRow
          icon={<ShieldCheck size={19} />}
          title="Seus dados, seu controle"
          description="Suas mensagens são processadas com segurança pela Edge Function."
        >
          <Link to="/privacidade" className="text-button">
            Saiba mais <ChevronRight size={15} />
          </Link>
        </SettingRow>
        <SettingRow icon={<History size={19} />} title="Gerenciar conversas" description="Veja seu espaço de conversas.">
          <Link to="/historico" className="text-button">
            Abrir <ChevronRight size={15} />
          </Link>
        </SettingRow>
      </div>
      <div className="settings-group">
        <h2>Sobre o Cardo.AI</h2>
        <p className="about-copy">
          Sua inteligência. Sem limites.
          <br />
          Um espaço acolhedor para aprender, criar e transformar ideias em possibilidades.
        </p>
        <div className="legal-links">
          <Link to="/boas-vindas">
            Conheça o Cardo.AI <ArrowUpRight size={14} />
          </Link>
          <Link to="/termos">
            Termos de uso <ArrowUpRight size={14} />
          </Link>
          <Link to="/privacidade">
            Privacidade <ArrowUpRight size={14} />
          </Link>
        </div>
        <span className="version-tag">Cardo.AI · IA conectada</span>
      </div>
    </div>
  );
}

export function WelcomeScreen() {
  return (
    <div className="onboarding-page">
      <Brand />
      <div className="onboarding-art">
        <BrandSymbol large />
        <span className="orbit-label orbit-one">
          <Sparkles size={15} />
          Crie
        </span>
        <span className="orbit-label orbit-two">Aprenda</span>
        <span className="orbit-label orbit-three">Descubra</span>
      </div>
      <span className="eyebrow">BEM-VINDO AO CARDO.AI</span>
      <h1>
        Sua inteligência.
        <br />
        <span>Sem limites.</span>
      </h1>
      <p>
        Um novo espaço para pensar, aprender e criar.
        <br />
        Descubra até onde suas ideias podem chegar.
      </p>
      <Link to="/cadastro" className="primary-button">
        Criar conta <ArrowRight size={17} />
      </Link>
      <Link to="/entrar" className="secondary-button">
        Já tenho uma conta
      </Link>
      <Link to="/" className="text-button">
        Ir para o chat <ArrowUpRight size={16} />
      </Link>
      <small>Cardo.AI · Conectado ao Supabase e OpenAI</small>
    </div>
  );
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (lower.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (lower.includes('user already registered')) return 'Este e-mail já está cadastrado.';
  if (lower.includes('rate limit')) return 'Muitas tentativas em sequência. Aguarde alguns instantes.';
  return message;
}

export function AccountScreen({ kind }: { kind: 'login' | 'register' | 'recovery' }) {
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const navigate = useNavigate();

  const registering = kind === 'register';
  const recovery = kind === 'recovery';

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setFeedback('');

    if (registering) {
      const issue = validateRegistrationPassword(password, confirmPassword);
      if (issue) {
        setFeedback(issue);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (registering) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            ...(typeof window !== 'undefined' ? { emailRedirectTo: window.location.origin } : {}),
          },
        });
        if (error) {
          setFeedback(translateAuthError(error.message));
          return;
        }
        if (data.session) {
          void navigate({ to: '/' });
          return;
        }
        setFeedback('Conta criada! Verifique sua caixa de entrada para confirmar o e-mail antes de entrar.');
      } else if (recovery) {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          typeof window !== 'undefined' ? { redirectTo: `${window.location.origin}/entrar` } : undefined,
        );
        if (error) {
          setFeedback(translateAuthError(error.message));
          return;
        }
        setFeedback('Se o e-mail estiver cadastrado, enviamos um link de recuperação para você.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setFeedback(translateAuthError(error.message));
          return;
        }
        void navigate({ to: '/' });
      }
    } catch (err) {
      console.error('Auth error', err);
      setFeedback('Não foi possível conectar ao serviço de autenticação. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="account-page">
      <Brand />
      <div className="account-card">
        <span className="eyebrow">SEU PRÓXIMO PASSO</span>
        <h1>
          {registering ? 'Dê espaço às suas ideias.' : recovery ? 'Vamos recomeçar.' : 'Bom ter você de volta.'}
        </h1>
        <p>
          {registering
            ? 'Conheça seu novo parceiro para pensar.'
            : recovery
              ? 'Recupere o acesso à sua conta.'
              : 'Suas possibilidades estão esperando.'}
        </p>
        <div className="preview-callout">
          Autenticação protegida via Supabase Auth para manter seu histórico e suas conversas privados.
        </div>
        <form onSubmit={(e) => void handleSubmit(e)}>
          {registering && (
            <label>
              Nome completo
              <input
                autoComplete="name"
                required
                placeholder="Como podemos chamar você?"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </label>
          )}
          <label>
            E-mail
            <input
              type="email"
              autoComplete="email"
              required
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {!recovery && (
            <label>
              Senha
              <input
                type="password"
                autoComplete={registering ? 'new-password' : 'current-password'}
                minLength={8}
                required
                placeholder="No mínimo 8 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          {registering && (
            <>
              <label>
                Confirme sua senha
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  placeholder="Repita sua senha"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    e.currentTarget.setCustomValidity(
                      password !== e.target.value ? 'As senhas precisam ser iguais.' : '',
                    );
                  }}
                />
              </label>
              <label className="check-label">
                <input type="checkbox" required />
                <span>
                  Li os <Link to="/termos">termos de uso</Link> e a <Link to="/privacidade">política de privacidade</Link>.
                </span>
              </label>
            </>
          )}
          {kind === 'login' && (
            <Link className="forgot-link" to="/recuperar-senha">
              Esqueci minha senha
            </Link>
          )}
          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting
              ? 'Processando...'
              : registering
                ? 'Criar conta'
                : recovery
                  ? 'Enviar link de recuperação'
                  : 'Entrar'}{' '}
            <ArrowRight size={17} />
          </button>
          {feedback && (
            <p className="form-feedback" role="status">
              {feedback}
            </p>
          )}
        </form>
        <div className="account-switch">
          {registering ? (
            <>
              Já tem uma conta? <Link to="/entrar">Entrar</Link>
            </>
          ) : (
            <>
              Novo por aqui? <Link to="/cadastro">Criar conta</Link>
            </>
          )}
        </div>
        <Link className="text-button" to="/">
          Voltar para o chat <ArrowUpRight size={15} />
        </Link>
      </div>
    </div>
  );
}

export function LegalScreen({ privacy }: { privacy: boolean }) {
  return (
    <div className="secondary-page narrow-page">
      <PageHeading
        eyebrow="TRANSPARÊNCIA DESDE O INÍCIO"
        title={privacy ? 'Privacidade no Cardo.AI.' : 'Termos de uso.'}
        text="Informações sobre como suas conversas funcionam no Cardo.AI."
      />
      <div className="settings-group legal-copy">
        <h2>{privacy ? 'O que acontece com seus dados' : 'Como o Cardo.AI funciona'}</h2>
        <p>
          Suas mensagens autenticadas são enviadas com segurança para a Edge Function do Supabase, que encaminha o
          contexto necessário ao provedor de inteligência artificial configurado no servidor e salva seu histórico na
          sua conta.
        </p>
        <p>
          Chaves secretas de API ficam protegidas exclusivamente nas variáveis secretas do Supabase e nunca são expostas
          no navegador.
        </p>
        <h2>{privacy ? 'Seus controles' : 'Responsabilidade nas respostas'}</h2>
        <p>
          Respostas geradas por inteligência artificial podem conter imprecisões. Revise informações importantes antes
          de tomar decisões críticas.
        </p>
        <Link to="/" className="text-button">
          Voltar para suas ideias <ArrowRight size={17} />
        </Link>
      </div>
    </div>
  );
}
