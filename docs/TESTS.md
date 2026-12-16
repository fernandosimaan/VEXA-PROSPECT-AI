# TESTS — Vexa Prospect AI

| Data | Etapa | Teste | Resultado |
|---|---|---|---|
| 2026-12-16 | 0 — Documentação | Estrutura de pastas, docs e `.gitignore` conferidos via terminal (`.env.example` rastreável, `.env` ignorado). Commit só após aprovação | OK |
| 2026-12-16 | 1 — Banco | Migrations aplicadas em Postgres 16 local com shim Supabase (`tests/db/supabase-shim.sql`); RLS ativo em 20/20 tabelas | OK |
| 2026-12-16 | 1 — Banco | `tests/db/validation.sql`: 10 passos da Parte 3.4 + RLS (sales/admin/inativo/anon), dedup, normalização, coerência deal/empresa, aprovação de mensagens, não contatar, idempotência, histórico, bloqueio de segredos | 34/34 OK |
| 2026-12-16 | 1 — Banco | ROLLBACK do script não deixa linhas residuais | OK |
| 2026-12-16 | 1 — Banco | Supabase real, 4 migrations: validação falhou — `permission denied for table services` (projeto novo sem GRANTs padrão) | Corrigido (migration `grants`; shim atualizado e reproduz o erro) |
| 2026-12-16 | 1 — Banco | Supabase real após `grants`: `validation_remote.sql` | 33/33 OK |
| 2026-12-16 | 1 — Banco | Advisors: 3 SECURITY DEFINER expostos, 3 políticas initplan, 14 FKs sem índice | Corrigido (migration `hardening`) → segurança 0; performance só "unused_index" (esperado, banco vazio) |
| 2026-12-16 | 1 — Banco | Supabase real após `hardening`: `validation_remote.sql`; contagem pós-teste (users/profiles/companies/logs = 0) | 33/33 OK, sem resíduos |
| 2026-12-16 | 1 — Banco | Catálogo: migrations `service_catalog` + seed; local aplicado 2× (idempotente); Supabase: 10 serviços (0 incompletos), 5 soluções, 18 vínculos; RLS 22/22; validação 33/33 local | OK |
| 2026-12-16 | 1 — Banco | Advisor de segurança após catálogo: só "Leaked password protection" (config de Auth no painel) | Pendente (usuário) |
| 2026-12-16 | 2 — Fundação | `npm run lint`, `npm run typecheck`, `npm run build` (Next 16.5, Turbopack) | OK |
| 2026-12-16 | 2 — Fundação | Servidor standalone: 8 rotas 200, rota inexistente 404, CSS 200, sem header `x-powered-by` | OK |
| 2026-12-16 | 2 — Fundação | `/api/health` com Supabase inacessível (rede do ambiente de teste bloqueia supabase.co) → 503 + "Falha" | OK (caminho de erro) |
| 2026-12-16 | 2 — Fundação | `/api/health` contra endpoint Supabase simulado local (verifica header `apikey`) → 200 + "Conectado" | OK (caminho de sucesso) |
| 2026-12-16 | 2 — Fundação | Playwright/Chrome: navegação por clique marca item ativo; menu mobile abre e fecha ao navegar; sem overflow horizontal em 390px; capturas desktop 1440px e mobile | OK (corrigido overflow no mobile) |
| 2026-12-16 | 2 — Fundação | Bundle do navegador: 0 ocorrências de segredos | OK |
| — | 2 — Fundação | Conexão real com Supabase a partir do app | Pendente: validar no VPS ou na máquina do usuário (`npm run dev` → /configuracoes) |
