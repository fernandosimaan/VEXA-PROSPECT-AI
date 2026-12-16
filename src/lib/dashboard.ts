import { z } from "zod";

// Formato retornado por public.dashboard_metrics() (numeric chega como number ou string).
const num = z.union([z.number(), z.string()]).transform((v) => Number(v)).pipe(z.number().finite());

export const metricsSchema = z.object({
  total_companies: num,
  active_leads: num,
  open_deals: num,
  open_deals_value: num,
  pending_tasks: num,
  overdue_tasks: num,
  open_proposals: num,
  open_proposals_value: num,
  won_deals: num,
  closed_revenue: num,
  generated_at: z.string(),
});

export type DashboardMetrics = z.infer<typeof metricsSchema>;

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("pt-BR");

export const formatBRL = (v: number) => brl.format(v);
export const formatInt = (v: number) => int.format(v);

export function plural(n: number, one: string, many: string) {
  return `${formatInt(n)} ${n === 1 ? one : many}`;
}
