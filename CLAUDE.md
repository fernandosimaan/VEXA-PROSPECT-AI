# CLAUDE.md — Regras permanentes (Vexa Prospect AI)

## Início de cada sessão
1. Ler `docs/PROGRESS.md` e este arquivo.
2. Ler outros docs **somente** se relevantes para a tarefa.
3. Não reanalisar o projeto inteiro se a documentação já responde.

## Stack e comandos
- Next.js **16.5** (App Router, `cacheComponents` + `partialPrefetching`, Turbopack). APIs diferem do conhecimento prévio: consultar `AGENTS.md` e `node_modules/next/dist/docs/` antes de usar recursos novos. Middleware agora se chama **Proxy** (`src/proxy.ts`).
- Dados dinâmicos em Server Components: dentro de `<Suspense>`; usar `await connection()` quando não houver cookies/headers.
- `npm run dev` · `npm run check` (lint + typecheck + build) · `npm run typecheck` roda `next typegen` antes do `tsc`.
- Variáveis `NEXT_PUBLIC_*` são embutidas no build (não mudam em runtime).
- Banco: migrations em `supabase/migrations/` com GRANT explícito e RLS; validar com `tests/db/validation_remote.sql`.

## Regras obrigatórias
1. Uma etapa por vez. Não antecipar etapas futuras.
2. Não reescrever arquivos que funcionam sem necessidade.
3. Banco: toda alteração via migration versionada em `supabase/migrations/`.
4. Infraestrutura: explicar impacto antes de alterar.
5. Dependências: justificar cada instalação (registrar em `docs/DECISIONS.md` se relevante).
6. Nunca criar dados fictícios em produção. Nunca simular conexões reais.
7. Nunca inventar credenciais. Credenciais só via variáveis de ambiente.
8. Comandos destrutivos, migrations destrutivas, exclusão de dados: só com autorização explícita.
9. Não modificar `.env` existentes sem autorização. Nunca commitar `.env`.
10. Testar tudo que for implementado e registrar em `docs/TESTS.md`.
11. Atualizar `docs/PROGRESS.md` e `docs/CHANGELOG.md` ao fim de cada etapa.
12. Decisões arquiteturais → `docs/DECISIONS.md`.
13. Não avançar de fase sem aprovação do usuário (checkpoints em `docs/DEVELOPMENT_PLAN.md`).
14. Commit Git após cada etapa aprovada.

## Segurança
- Páginas: dados do usuário só via `getCurrentUser()` (`src/lib/auth/user.ts`), dentro de `<Suspense>`.
- **Toda Server Action que altera dados começa com `getActionUser()`** (valida sessão + perfil ativo). O proxy não basta.
- Redirecionamentos com destino vindo do usuário: sempre `safeNextPath()`.
- `SUPABASE_SERVICE_ROLE_KEY` e chaves de IA: somente no servidor (route handlers / server actions / n8n). Nunca em `NEXT_PUBLIC_*`.
- RLS habilitado em todas as tabelas de dados comerciais.
- Webhooks: autenticação por segredo/HMAC, validação de payload, idempotência.
- Mensagens comerciais: sempre rascunho + aprovação humana. Sem disparo automático.
- Respeitar `do_not_contact`.

## Economia de tokens
- Edições pontuais; não reproduzir arquivos inteiros.
- Usar terminal para verificar estruturas e resultados.
- Código convencional para normalização, deduplicação, cálculos, validação, filtros, status. IA só quando necessário.
- Sem pesquisas externas se a documentação local bastar.

## Formato de resposta ao concluir tarefa
1. O que foi implementado.
2. Arquivos criados ou modificados.
3. Testes realizados e resultados.
4. Pendências ou bloqueios.
5. Próxima etapa recomendada.

## Critério de "pronto"
Código + teste executado + resultado registrado + integração verificada (se aplicável) + documentação atualizada.
