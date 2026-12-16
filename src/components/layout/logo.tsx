import Image from "next/image";
import { cn } from "@/lib/utils";

/** Logo oficial Vexa Flows (ícone extraído de public/brand/vexa-flows-logo.jpg). */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <Image src="/brand/vexa-icon.png" alt={compact ? "Vexa Flows" : ""} width={34} height={34} priority className="shrink-0" />
      {!compact && (
        <div className="leading-tight">
          <div className="text-[15px] font-bold text-white">Vexa Flows</div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-brand-300">Prospect AI</div>
        </div>
      )}
    </div>
  );
}
