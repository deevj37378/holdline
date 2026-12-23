import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
// Tests never reach real services: drop provider keys that .env.local may hold.
for (const k of Object.keys(process.env))
  if (/^(CLOUDFLARE_|SAFE_BROWSING|GROQ_|ANTHROPIC_|GEMINI_|AI_GATEWAY|VERCEL_OIDC|RESEND_)/.test(k)) delete process.env[k];
