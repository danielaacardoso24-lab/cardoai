// Provider-agnostic AI layer. Swap providers by adding an implementation and changing getAiProvider().
import { createOpenAiProvider } from './openai.server';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };
export type AiReply = { ok: true; text: string } | { ok: false; code: 'missing_config' | 'unavailable' | 'empty'; message: string };
export interface AiProvider { name: string; reply(input: { instructions: string; turns: ChatTurn[] }): Promise<AiReply> }

export function getAiProvider(): AiProvider | null {
  const key = process.env['OPENAI_API_KEY'];
  if (!key) return null;
  return createOpenAiProvider(key, process.env['OPENAI_MODEL'] ?? 'gpt-5-mini');
}

const base = 'Você é o Cardo.AI, um assistente acolhedor, claro e honesto. Responda sempre em português do Brasil, salvo pedido contrário. Não invente fatos; quando não souber, diga.';
const modeGuides: Record<string, string> = {
  geral: 'Modo Geral: ajude em qualquer assunto com respostas objetivas.',
  estudo: 'Modo Estudo: explique passo a passo, com exemplos simples e verificações de entendimento.',
  criativo: 'Modo Criativo: proponha ideias originais e variadas.',
  negocios: 'Modo Negócios: responda com visão estratégica, prática e estruturada.',
  analista: 'Modo Analista: analise prós, contras, riscos e premissas com clareza.',
};
export function instructionsFor(mode: string) { return `${base}\n${modeGuides[mode] ?? modeGuides['geral'] ?? ''}`; }
