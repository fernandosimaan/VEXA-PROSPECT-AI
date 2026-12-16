# Banco — aplicação e validação

Projeto: **VEXA PROSPECT AI** · ref `ifwgmcwqcvbiswcbzxyi` · sa-east-1
Status: **8 migrations aplicadas em 2026-12-16** (via conector MCP). Nomes dos arquivos = versões registradas no Supabase.

## Migrations
| Versão | Conteúdo |
|---|---|
| `20261216162519_foundation` | pg_trgm, `set_updated_at`, `profiles`, papéis, trigger de novo usuário |
| `20261216162612_core_tables` | Tabelas dos módulos B–G, normalização, regras de negócio |
| `20261216162624_activity_log` | Histórico (linha do tempo) |
| `20261216162634_rls` | RLS e políticas |
| `20261216162901_grants` | Permissões explícitas (projetos novos não concedem SELECT/INSERT/... automaticamente e concedem TRUNCATE) |
| `20261216163018_hardening` | Helpers de permissão em `private`, triggers sem EXECUTE público, políticas com `(select ...)`, índices de FKs |
| `20261216173021_service_catalog` | `services.deliverables/commercial_model`, `service_bundles`, `service_bundle_items` |
| `20261216173056_seed_service_catalog` | Catálogo real da Vexa (gerado por `scripts/gen_catalog.py`, idempotente) |

Novas migrations: criar arquivo em `supabase/migrations/` e aplicar via MCP ou `npx supabase db push` (após `npx supabase link --project-ref ifwgmcwqcvbiswcbzxyi`).

## Validar (não grava nada)
- **SQL Editor / MCP:** executar `tests/db/validation_remote.sql`. O resultado esperado é um **erro proposital** `VALIDACAO_OK: 33 verificações passaram` (o erro desfaz a transação). Qualquer `FALHA:` indica problema.
- **psql:** `psql "<connection string>" -f tests/db/validation.sql` → 34 `OK` e ROLLBACK.

## Usuários
- `vexaflows@gmail.com` — **admin** (convidado em 2026-12-16; aceitar convite por e-mail).
- Novos usuários entram como `sales`. Promover: `update public.profiles set role = 'admin' where email = '...';`

## Configuração manual no painel
1. **Authentication → Sign In / Providers**: desativar "Allow new users to sign up" (cadastro só por convite).
2. **Authentication → Attack Protection**: ativar "Leaked password protection" (advisor de segurança; disponível conforme o plano).

## Teste local
`tests/db/supabase-shim.sql` emula `auth`, papéis e os privilégios padrão de projetos Supabase novos em um Postgres comum. **Nunca aplicar no Supabase.**
