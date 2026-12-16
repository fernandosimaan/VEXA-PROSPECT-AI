import { getCurrentUser } from "@/lib/auth/user";
import { UserMenuButton } from "./user-menu-button";

/** Lê a sessão no servidor (dentro de <Suspense>) e entrega só dados não sensíveis ao cliente. */
export async function UserMenu() {
  const user = await getCurrentUser();
  return <UserMenuButton name={user.fullName} email={user.email} role={user.role} />;
}
