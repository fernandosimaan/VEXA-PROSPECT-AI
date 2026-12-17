"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createCampaignAction } from "@/lib/hunter/actions";
import type { FormState } from "@/lib/auth/validation";
import { Card, CardBody } from "@/components/ui/card";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";

export function CampaignForm({ services }: { services: { id: string; name: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(createCampaignAction, {});
  const v = (k: string, d = "") => state.values?.[k] ?? d;
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="max-w-2xl space-y-6">
      {state.message && <FormAlert>{state.message}</FormAlert>}
      <Card><CardBody className="space-y-4">
        <Field label="Nome da campanha *" name="name" placeholder="Ex.: Dentistas Asa Sul — dez/2026" defaultValue={v("name")} error={e.name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="O que buscar *" name="segment" placeholder="Ex.: clínica odontológica" defaultValue={v("segment")} error={e.segment}
            hint="Use o termo como alguém buscaria no Google Maps." />
          <Field label="Região *" name="location" placeholder="Ex.: Asa Sul, Brasília - DF" defaultValue={v("location")} error={e.location}
            hint="Bairro + cidade dá resultados mais precisos." />
        </div>
        <Field label="Quantidade de empresas *" name="target_quantity" type="number" min={1} max={60} defaultValue={v("target_quantity", "20")}
          error={e.target_quantity} hint="Até 60 por campanha (limite do Google por busca). Cada 20 empresas = 1 requisição." />
      </CardBody></Card>
      {services.length > 0 && (
        <Card><CardBody>
          <p className="mb-3 text-sm font-medium text-ink">Serviços que pretende oferecer (opcional)</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {services.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" name="service_ids" value={s.id} className="size-4 accent-brand-600" /> {s.name}
              </label>
            ))}
          </div>
        </CardBody></Card>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Criando…">Criar campanha</SubmitButton>
        <Link href="/campanhas" className="text-sm text-muted hover:text-ink">Cancelar</Link>
      </div>
    </form>
  );
}
