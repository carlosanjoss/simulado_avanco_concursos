# Isolated Asaas Sandbox relay
Deploy the two source files to the existing homologation project only. The edge gateway does not verify Supabase JWTs for this function because Asaas sends its own authentication header, verified by the function before any forwarding. Preserve protection on the dev branch. The relay has one hardcoded dev destination, never follows redirects, never reflects an upstream response body, and only acknowledges an event with HTTP 200 after the dev handler has acknowledged it. The dev handler remains responsible for canonical lookup and deduplication. Do not register or deploy this bridge for production.

Secrets go in the homologation Edge Function secrets store, never in Git:
- `AVANCO_ASAAS_RELAY_TOKEN`: random 64 lowercase hex characters. Set the same value on the Sandbox webhook and the dev-only Vercel `ASAAS_SANDBOX_WEBHOOK_TOKEN`. Vercel must make a fresh Preview deployment following rotation.
- `AVANCO_ASAAS_RELAY_VERCEL`: the existing Vercel automation access credential, held privately in the homologation project; never send it to Asaas or place it in a URL. It is scoped by Vercel to its project, not the webhook; the relay constrains its use to the single hardcoded dev route. Do not reuse this bridge for wider operations.

Run `node integrations/asaas-sandbox-relay/test.mjs`. For cleanup deactivate the webhook in Asaas Sandbox first, then delete the function and its two private secrets. No change to Vercel deployment protection or production is needed.
