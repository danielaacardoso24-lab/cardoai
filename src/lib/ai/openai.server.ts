
import type { AiProvider, AiReply } from './provider.server';

type ResponsesOutput = {
  output_text?: string;
  output?: {
    type?: string;
    content?: {
      type?: string;
      text?: string;
    }[];
  }[];
};

export function createOpenAiProvider(
  apiKey: string,
  model: string,
): AiProvider {
  return {
    name: 'openai',

    async reply({ instructions, turns }): Promise<AiReply> {
      let res: Response;

      try {
        res = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            instructions,
            input: turns.map((t) => ({
              role: t.role,
              content: t.content,
            })),
          }),
        });
      } catch (e) {
        console.error('OpenAI request failed', e);

        return {
          ok: false,
          code: 'unavailable',
          message:
            'Não foi possível falar com o serviço de IA agora. Tente novamente em instantes.',
        };
      }

      if (!res.ok) {
        const errorBody = (await res.text()).slice(0, 500);

        console.error(
          'OpenAI error',
          res.status,
          errorBody,
        );

        if (res.status === 401) {
          return {
            ok: false,
            code: 'missing_config',
            message:
              'A chave da OpenAI foi recusada. Verifique a chave configurada.',
          };
        }

        if (res.status === 429) {
          return {
            ok: false,
            code: 'unavailable',
            message:
              'O serviço de IA atingiu o limite de uso ou de créditos. Tente mais tarde.',
          };
        }

        return {
          ok: false,
          code: 'unavailable',
          message:
            `O serviço de IA está indisponível no momento (HTTP ${res.status}). Tente novamente.`,
        };
      }

      const data = (await res.json()) as ResponsesOutput;

      const text =
        data.output_text ??
        (data.output ?? [])
          .flatMap((o) => o.content ?? [])
          .filter((c) => c.type === 'output_text')
          .map((c) => c.text ?? '')
          .join('');

      if (!text.trim()) {
        return {
          ok: false,
          code: 'empty',
          message: 'A IA não retornou uma resposta. Tente reformular.',
        };
      }

      return {
        ok: true,
        text,
      };
    },
  };
}
