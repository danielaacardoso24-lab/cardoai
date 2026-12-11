import type { AiProvider, AiReply } from './ai-provider.ts';

type ResponsesOutput = {
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
};

export function extractOpenAiOutputText(data: ResponsesOutput): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }
  return (data.output ?? [])
    .flatMap((item) => item.content ?? [])
    .filter((content) => content.type === 'output_text' || typeof content.text === 'string')
    .map((content) => content.text ?? '')
    .join('');
}

export function createOpenAiProvider(
  apiKey: string,
  model: string,
  fetchFn: typeof fetch = fetch,
): AiProvider {
  return {
    name: 'openai',
    async reply({ instructions, turns }): Promise<AiReply> {
      let res: Response;
      try {
        res = await fetchFn('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            instructions,
            input: turns.map((turn) => ({ role: turn.role, content: turn.content })),
          }),
        });
      } catch (error) {
        console.error('OpenAI request failed', error);
        return {
          ok: false,
          code: 'unavailable',
          message: 'Não foi possível conectar ao serviço de IA agora. Tente novamente em instantes.',
        };
      }

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        console.error('OpenAI error', res.status, bodyText.slice(0, 500));
        if (res.status === 401 || res.status === 403) {
          return {
            ok: false,
            code: 'missing_config',
            message: 'A chave OPENAI_API_KEY no Supabase foi recusada pela OpenAI. Verifique a credencial configurada.',
          };
        }
        if (res.status === 429) {
          return {
            ok: false,
            code: 'unavailable',
            message: 'O serviço de IA atingiu o limite de requisições ou de créditos. Tente novamente em instantes.',
          };
        }
        return {
          ok: false,
          code: 'unavailable',
          message: 'O serviço de IA está temporariamente indisponível. Tente novamente em alguns instantes.',
        };
      }

      const data = (await res.json()) as ResponsesOutput;
      const text = extractOpenAiOutputText(data);
      if (!text.trim()) {
        return {
          ok: false,
          code: 'empty',
          message: 'A IA não retornou uma resposta válida. Tente reformular sua mensagem.',
        };
      }

      return { ok: true, text };
    },
  };
}
