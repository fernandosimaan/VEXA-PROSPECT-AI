import Image from "next/image";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-brand-950 px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-brand-600/25 blur-3xl"
      />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image src="/brand/vexa-icon.png" alt="" width={56} height={56} priority />
          <p className="mt-3 text-lg font-bold text-white">Vexa Flows</p>
          <p className="text-xs font-medium uppercase tracking-wider text-brand-300">Prospect AI</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white p-6 shadow-2xl sm:p-7">{children}</div>
        <p className="mt-6 text-center text-xs text-brand-300/70">Acesso restrito à equipe Vexa Flows.</p>
      </div>
    </div>
  );
}
