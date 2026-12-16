import openpyxl, sys
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
q = lambda v: "null" if v is None else "'" + str(v).strip().replace("'", "''") + "'"
svc = [r for r in wb['Catálogo de serviços'].iter_rows(min_row=2, values_only=True) if r[0]]
names = [r[0].strip() for r in svc]
alias = {  # nomes abreviados usados na aba "Soluções integradas"
 'Agentes de IA': 'Agentes de IA para WhatsApp', 'Automações': 'Automações e integração de processos',
 'CRM': 'CRM e funil de vendas', 'Sites e landing pages': 'Sites institucionais e landing pages',
 'E-commerce': 'E-commerce e lojas virtuais', 'Dashboards': 'Dashboards e relatórios gerenciais'}
out = ["-- Catálogo real de serviços e soluções integradas da Vexa Flows.",
       "-- Gerado de catalogo_servicos_vexa_flows.xlsx (fonte: vexaflows.com, 16/12/2026). Idempotente.", ""]
out.append("insert into public.services (name, description, target_audience, problems_solved, benefits, deliverables, commercial_model) values")
out.append(",\n".join("  (" + ", ".join(q(c) for c in r[:7]) + ")" for r in svc))
out.append("on conflict (name) do update set description = excluded.description, target_audience = excluded.target_audience,\n"
           "  problems_solved = excluded.problems_solved, benefits = excluded.benefits,\n"
           "  deliverables = excluded.deliverables, commercial_model = excluded.commercial_model;\n")
bundles = [r for r in wb['Soluções integradas'].iter_rows(min_row=2, values_only=True) if r[0]]
out.append("insert into public.service_bundles (name, description, when_to_recommend) values")
out.append(",\n".join(f"  ({q(r[0])}, {q(r[2])}, {q(r[3])})" for r in bundles))
out.append("on conflict (name) do update set description = excluded.description, when_to_recommend = excluded.when_to_recommend;\n")
pairs = []
for r in bundles:
    for part in r[1].split('+'):
        n = alias.get(part.strip(), part.strip())
        if n not in names: sys.exit(f"Serviço não encontrado: {part!r} em {r[0]}")
        pairs.append((r[0].strip(), n))
out.append("insert into public.service_bundle_items (bundle_id, service_id)\nselect b.id, s.id from (values")
out.append(",\n".join(f"  ({q(b)}, {q(s)})" for b, s in pairs))
out.append(") v(bundle, service)\njoin public.service_bundles b on b.name = v.bundle\njoin public.services s on s.name = v.service\non conflict do nothing;")
print("\n".join(out))
print(f"-- {len(svc)} serviços, {len(bundles)} soluções, {len(pairs)} vínculos", file=sys.stderr)
