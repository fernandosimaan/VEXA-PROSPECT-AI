import { z } from "zod";
import { MAX_RESULTS_PER_QUERY } from "@/lib/hunter/places";

export const CAMPAIGN_STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho", active: "Ativa", paused: "Pausada", completed: "Executada", cancelled: "Cancelada",
};

export const campaignSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da campanha.").max(120, "Máximo de 120 caracteres."),
  segment: z.string().trim().min(2, "Informe o que buscar (ex.: clínica odontológica).").max(100, "Máximo de 100 caracteres."),
  location: z.string().trim().min(2, "Informe a região (ex.: Asa Sul, Brasília - DF).").max(150, "Máximo de 150 caracteres."),
  target_quantity: z.coerce
    .number({ message: "Informe a quantidade." })
    .int("Use um número inteiro.")
    .min(1, "Mínimo de 1.")
    .max(MAX_RESULTS_PER_QUERY, `Máximo de ${MAX_RESULTS_PER_QUERY} por campanha (limite do Google por busca).`),
  service_ids: z.array(z.uuid()).max(10).default([]),
});
export type CampaignInput = z.infer<typeof campaignSchema>;
