/** Junta classes CSS ignorando valores falsos. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

type EnterEvent = { key: string; shiftKey: boolean; keyCode?: number; nativeEvent?: { isComposing?: boolean } };
/**
 * Enter envia só com teclado físico (computador). No celular/tablet (toque), Enter quebra linha e o envio é pelo botão:
 * o "retorno" do teclado e o autocorretor disparavam envios com o texto pela metade. Ignora composição (IME/autocorretor).
 */
export function enterSubmits(e: EnterEvent, coarsePointer = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches): boolean {
  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent?.isComposing || e.keyCode === 229) return false;
  return !coarsePointer;
}
