"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import type { FormState } from "@/lib/auth/validation";
import { uuidSchema } from "@/lib/crm/validation";
import { auditCompany } from "@/lib/auditor/run";

/** Botão "Analisar com IA" da página da empresa. */
export async function analyzeCompanyAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };
  const id = uuidSchema.safeParse(fd.get("id"));
  if (!id.success) return { message: "Empresa inválida." };
  const r = await auditCompany(await createClient(), id.data, { force: fd.get("force") === "1" });
  if (r.version && !r.reused) {
    revalidatePath(`/empresas/${id.data}`);
    revalidatePath("/empresas");
  }
  return { ok: r.ok, message: r.message };
}
