# CLAUDE.md — Regras permanentes (Vexa Prospect AI)

## Início de cada sessão
1. Ler `docs/PROGRESS.md` e este arquivo.
2. Ler outros docs **somente** se relevantes para a tarefa.
3. Não reanalisar o projeto inteiro se a documentação já responde.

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
