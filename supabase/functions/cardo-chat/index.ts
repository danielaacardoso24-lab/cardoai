import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleCardoChatRequest } from './handler.ts';

Deno.serve((req: Request) =>
  handleCardoChatRequest(req, {
    env: Deno.env,
    createSupabaseClient: (url: string, key: string, authHeader: string) =>
      createClient(url, key, {
        global: { headers: { Authorization: authHeader } },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }),
  }),
);
