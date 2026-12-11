
export type ChatTurn = {
  role: 'user' | 'assistant';
  content: string;
};

export type AiReply =
  | { ok: true; text: string }
  | {
      ok: false;
      code: 'missing_config' | 'unavailable' | 'empty';
      message: string;
    };

export interface AiProvider {
  name: string;
  reply(input: {
    instructions: string;
    turns: ChatTurn[];
  }): Promise<AiReply>;
}

type GeminiResponse = {
  candidates?: {
    content?: {
      parts?: { text?: string }[];
    };
  }[];
};

export function getAiProvider(): AiProvider | null {
  const key = process.env['GEMINI_API_KEY'];

  if (!key) return null;

  return {
    name: 'gemini',

    async reply({ instructions, turns }): Promise<AiReply> {
      try {
        const response = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': key,
            },
            body: JSON.stringify({
              system_instruction: {
                parts: [{ text: instructions }],
              },
              contents: turns.map((turn) => ({
                role: turn.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: turn.content }],
              })),
            }),
          },
        );

        if (!response.ok) {
          const details = (await response.text()).slice(0, 500);
          console.error('Gemini API error:', response.status, details);

          if (response.status === 429) {
            return {
              ok: false,
              code: 'unavailable',
              message:
                'O Gemini atingiu o limite de uso. Tente novamente mais tarde.',
            };
          }

          if (response.status === 401 || response.status === 403) {
            return {
              ok: false,
              code: 'missing_config',
              message:
                'Não foi possível autenticar no Gemini. Verifique a chave de API.',
            };
          }

          return {
            ok: false,
            code: 'unavailable',
            message: `O Gemini está indisponível no momento (HTTP ${response.status}).`,
          };
        }

        const data = (await response.json()) as GeminiResponse;

        const text = (data.candidates ?? [])
          .flatMap((candidate) => candidate.content?.parts ?? [])
          .map((part) => part.text ?? '')
          .join('');

        if (!text.trim()) {
          return {
            ok: false,
            code: 'empty',
            message: 'O Gemini não retornou uma resposta. Tente novamente.',
          };
        }

        return { ok: true, text };
      } catch (error) {
        console.error('Gemini request failed:', error);

        return {
          ok: false,
          code: 'unavailable',
          message:
            'Não foi possível conectar ao Gemini. Tente novamente em instantes.',
        };
      }
    },
  };
}

const base =
  'Você é o Cardo.AI, um assistente acolhedor, claro e honesto. Responda sempre em português do Brasil, salvo pedido contrário. Não invente fatos; quando não souber, diga.';

const modeGuides: Record<string, string> = {
  geral: 'Modo Geral: ajude em qualquer assunto com respostas objetivas.',
  estudo:
    'Modo Estudo: explique passo a passo, com exemplos simples e verificações de entendimento.',
  criativo: 'Modo Criativo: proponha ideias originais e variadas.',
  negocios:
    'Modo Negócios: responda com visão estratégica, prática e estruturada.',
  analista:
    'Modo Analista: analise prós, contras, riscos e premissas com clareza.',
};

export function instructionsFor(mode: string) {
  return `${base}\n${modeGuides[mode] ?? modeGuides['geral'] ?? ''}`;
}
