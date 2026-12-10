import { timingSafeEqual } from "node:crypto";

const PROJECT = "https://xgcktasesgsdederinjp.supabase.co";
const DESTINATION = "https://avancositequestions-git-dev-avanco-concursos.vercel.app/api/webhooks/asaas";
const MAX_BYTES = 65_536;

function reply(code, label) {
  return new Response(label ? JSON.stringify({error: label}) : null, {
    status: code,
    headers: {"cache-control":"no-store","content-type":"application/json"},
  });
}

export function createRelay({project, token, vercelSecret, forward = fetch}) {
  return async function receive(req) {
    if (req.method !== "POST") return reply(405, "method_not_allowed");
    if (project !== PROJECT || !/^[a-f0-9]{64}$/.test(token ?? "") || !vercelSecret) return reply(503, "relay_unavailable");
    const provided = req.headers.get("asaas-access-token") ?? "";
    if (!/^[a-f0-9]{64}$/.test(provided) || !timingSafeEqual(new TextEncoder().encode(provided), new TextEncoder().encode(token))) {
      return reply(401, "invalid_token");
    }
    if (!/^application\/json(?:\s*;.*)?$/i.test(req.headers.get("content-type") ?? "")) return reply(415, "unsupported_media_type");
    const length = req.headers.get("content-length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES)) return reply(413, "too_large");
    const reader = req.body?.getReader();
    if (!reader) return reply(400, "empty_body");
    const buffer = new Uint8Array(MAX_BYTES);
    let total = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        if (value.byteLength > MAX_BYTES - total) {
          void reader.cancel().catch(() => {});
          return reply(413, "too_large");
        }
        buffer.set(value, total);
        total += value.byteLength;
      }
    } catch { return reply(400, "invalid_body"); }
    if (!total) return reply(400, "empty_body");
    try {
      const upstream = await forward(DESTINATION, {
        method:"POST",
        redirect:"manual",
        headers:{"content-type":"application/json","asaas-access-token":token,"x-vercel-protection-bypass":vercelSecret},
        body: buffer.slice(0,total),
        signal: AbortSignal.timeout(24_000),
      });
      void upstream.body?.cancel().catch(() => {});
      if (upstream.status === 200) return reply(200);
      if (upstream.status === 400) return reply(400, "invalid_event");
      return reply(503, "preview_unavailable");
    } catch { return reply(503, "preview_unavailable"); }
  };
}
