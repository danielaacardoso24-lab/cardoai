// Provider-agnostic AI service layer for the cardo-chat Edge Function.
// To add or swap providers (e.g. Anthropic, Google Gemini), implement AiProvider
// and register it in getAiProvider().
import { createOpenAiProvider } from './openai-provider.ts';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export type AiReply =
  | { ok: true; text: string }
  | { ok: false; code: 'missing_config' | 'unavailable' | 'empty'; message: string };

export interface AiProvider {
  readonly name: string;
  reply(input: { instructions: string; turns: ChatTurn[] }): Promise<AiReply>;
}

export interface EnvReader {
  get(key: string): string | undefined;
}

export function getAiProvider(env: EnvReader): AiProvider | null {
  const providerName = (env.get('AI_PROVIDER') ?? 'openai').trim().toLowerCase();

  if (providerName === 'openai') {
    const key = env.get('OPENAI_API_KEY')?.trim();
    if (!key) return null;
    const model = env.get('OPENAI_MODEL')?.trim() || 'gpt-5-mini';
    return createOpenAiProvider(key, model);
  }

  return null;
}

const baseInstructions =
  'Você é o Cardo.AI, um assistente acolhedor, claro e honesto. Responda sempre em português do Brasil, salvo pedido contrário. Não invente fatos; quando não souber, diga.';

const modeGuides: Record<string, string> = {
  geral: 'Modo Geral: ajude em qualquer assunto com respostas objetivas.',
  estudo: 'Modo Estudo: explique passo a passo, com exemplos simples e verificações de entendimento.',
  criativo: 'Modo Criativo: proponha ideias originais e variadas.',
  negocios: 'Modo Negócios: responda com visão estratégica, prática e estruturada.',
  analista: 'Modo Analista: analise prós, contras, riscos e premissas com clareza.',
};

export function instructionsFor(mode: string): string {
  const normalized = mode.trim().toLowerCase();
  return `${baseInstructions}\n${modeGuides[normalized] ?? modeGuides['geral'] ?? ''}`;
}
