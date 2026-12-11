import type React from 'react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Globe2, GraduationCap, Lightbulb, BriefcaseBusiness, ChartNoAxesCombined } from 'lucide-react';
export const modes = [
  { id: 'geral', name: 'Cardo Geral', short: 'Geral', icon: Globe2, color: 'blue', description: 'Um novo olhar para qualquer assunto.', prompt: 'Me ajude a organizar minhas ideias para a semana.' },
  { id: 'estudo', name: 'Cardo Estudo', short: 'Estudo', icon: GraduationCap, color: 'lavender', description: 'Aprenda mais. Entenda de verdade.', prompt: 'Explique um assunto complexo de um jeito simples.' },
  { id: 'criativo', name: 'Cardo Criativo', short: 'Criativo', icon: Lightbulb, color: 'pink', description: 'Dê espaço para suas melhores ideias.', prompt: 'Vamos explorar ideias criativas para um novo projeto.' },
  { id: 'negocios', name: 'Cardo Negócios', short: 'Negócios', icon: BriefcaseBusiness, color: 'sage', description: 'Transforme possibilidades em estratégia.', prompt: 'Me ajude a estruturar um plano de negócios.' },
  { id: 'analista', name: 'Cardo Analista', short: 'Analista', icon: ChartNoAxesCombined, color: 'sand', description: 'Conecte os pontos. Encontre clareza.', prompt: 'Me ajude a analisar os prós e contras de uma decisão.' },
] as const;
export type ModeId = typeof modes[number]['id'];
type AppState = { mode: ModeId; setMode: (mode: ModeId) => void; dark: boolean; setDark: (dark: boolean) => void; draft: string; setDraft: (draft: string) => void; preview: string; setPreview: (preview: string) => void; notice: string; setNotice: (notice: string) => void; messages: ChatMessage[]; setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>; conversationId: string | null; setConversationId: (id: string | null) => void };
export type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string };
const AppContext = createContext<AppState | null>(null);
export function CardoProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ModeId>('geral');
  const [dark, setDark] = useState(false);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState('');
  const [notice, setNotice] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  return <AppContext.Provider value={{ mode, setMode, dark, setDark, draft, setDraft, preview, setPreview, notice, setNotice, messages, setMessages, conversationId, setConversationId }}>{children}</AppContext.Provider>;
}
export function useCardo() { const state = useContext(AppContext); if (!state) throw new Error('CardoProvider is required'); return state; }
