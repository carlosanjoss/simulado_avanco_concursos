import { createRelay } from "./relay.mjs";
Deno.serve(createRelay({
  project: Deno.env.get("SUPABASE_URL"),
  token: Deno.env.get("AVANCO_ASAAS_RELAY_TOKEN"),
  vercelSecret: Deno.env.get("AVANCO_ASAAS_RELAY_VERCEL"),
}));