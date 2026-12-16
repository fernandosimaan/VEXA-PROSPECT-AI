# Vexa Prospect AI

CRM com prospecção automatizada e inteligência comercial da Vexa Flows.

- Regras para o Claude: `CLAUDE.md`
- Estado atual: `docs/PROGRESS.md`
- Arquitetura: `docs/ARCHITECTURE.md`
- Plano: `docs/DEVELOPMENT_PLAN.md`

Stack: Next.js · TypeScript · Tailwind · Supabase · n8n · Claude/OpenAI/Gemini.

## Rodar localmente
```bash
npm install
cp .env.example .env.local   # preencher NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev                  # http://localhost:3000
```
Verificação completa: `npm run check` (lint + typecheck + build). Nunca commitar `.env*`.
