import type { Metadata } from "next";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function EsqueciSenhaPage() {
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Recuperar senha</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Enviaremos um link para você criar uma nova senha.</p>
      <ResetRequestForm />
    </>
  );
}
