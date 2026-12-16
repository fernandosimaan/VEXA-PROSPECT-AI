"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/user";
import {
  emailSchema,
  fieldErrors,
  newPasswordSchema,
  otpTypeSchema,
  profileSchema,
  safeNextPath,
  signInSchema,
  type FormState,
} from "@/lib/auth/validation";

const NETWORK_MSG = "Não foi possível conectar ao servidor de autenticação. Verifique sua conexão e tente novamente.";

/** Falha de rede/servidor (não é erro do usuário). */
function isNetworkError(error: { status?: number; name?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.name === "AuthRetryableFetchError" || error.status === 0 || (error.status ?? 0) >= 500;
}

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

// ---------- Login / logout ----------

export async function signInAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: str(fd, "email"), password: str(fd, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { email: str(fd, "email") } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Mensagem genérica: não revela se o e-mail existe.
    const message = isNetworkError(error)
      ? NETWORK_MSG
      : error.status === 429
        ? "Muitas tentativas. Aguarde alguns minutos e tente novamente."
        : "E-mail ou senha inválidos.";
    return { message, values: { email: parsed.data.email } };
  }
  redirect(safeNextPath(str(fd, "next")));
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

// ---------- Recuperação de senha ----------

export async function requestPasswordResetAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse({ email: str(fd, "email") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { email: str(fd, "email") } };

  const supabase = await createClient();
  // O link usa o template "Reset Password" do Supabase (ver supabase/README.md).
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email);
  if (isNetworkError(error)) return { message: NETWORK_MSG, values: { email: parsed.data.email } };
  if (error?.status === 429) {
    return { message: "Muitas solicitações. Aguarde alguns minutos.", values: { email: parsed.data.email } };
  }
  // Resposta idêntica exista ou não o e-mail (evita enumeração de usuários).
  return { ok: true, message: "Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha." };
}

// ---------- Confirmação de link (convite / recuperação) ----------

export async function confirmOtpAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const tokenHash = str(fd, "token_hash");
  const type = otpTypeSchema.safeParse(str(fd, "type"));
  if (!tokenHash || !type.success) return { message: "Link inválido." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type.data });
  if (error) {
    return {
      message: isNetworkError(error)
        ? NETWORK_MSG
        : "Este link é inválido ou expirou. Peça um novo convite ou uma nova recuperação de senha.",
    };
  }

  const needsPassword = type.data === "invite" || type.data === "recovery";
  redirect(needsPassword ? "/definir-senha" : safeNextPath(str(fd, "next")));
}

// ---------- Senha e perfil (exigem sessão) ----------

export async function updatePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };

  const parsed = newPasswordSchema.safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const weak = error.code === "weak_password" || /weak|pwned|leaked/i.test(error.message);
    const same = error.code === "same_password";
    return {
      message: isNetworkError(error)
        ? NETWORK_MSG
        : weak
        ? "Senha fraca ou já exposta em vazamentos. Escolha outra."
        : same
          ? "A nova senha precisa ser diferente da atual."
          : "Não foi possível salvar a senha. Tente novamente.",
    };
  }
  redirect("/");
}

export async function updateProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getActionUser();
  if (!user) return { message: "Sua sessão expirou. Entre novamente." };

  const parsed = profileSchema.safeParse({ fullName: str(fd, "fullName") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { fullName: str(fd, "fullName") } };

  const supabase = await createClient();
  // RLS + trigger garantem que só o próprio nome é alterado (papel/status são protegidos).
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", user.id);
  if (error) return { message: "Não foi possível salvar. Tente novamente.", values: { fullName: parsed.data.fullName } };

  revalidatePath("/", "layout");
  return { ok: true, message: "Perfil atualizado.", values: { fullName: parsed.data.fullName } };
}
