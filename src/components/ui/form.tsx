"use client";

import type React from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "./button";
import { cn } from "@/lib/utils";

export function Field({
  label,
  name,
  error,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; error?: string; hint?: ReactNode }) {
  const id = props.id ?? `f-${name}`;
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "block h-10 w-full rounded-lg border bg-white px-3 text-sm text-ink shadow-sm transition-colors",
          "placeholder:text-slate-400 focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-brand-500/30",
          "disabled:bg-slate-50 disabled:text-muted",
          error ? "border-red-400 focus:border-red-500" : "border-line focus:border-brand-500",
        )}
        {...props}
      />
      {error ? (
        <p id={`${id}-err`} className="text-xs text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, pendingText, ...props }: ButtonProps & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {pending ? (pendingText ?? children) : children}
    </Button>
  );
}

export function FormAlert({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  const tones = {
    error: "border-red-200 bg-red-50 text-red-700",
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    info: "border-brand-200 bg-brand-50 text-brand-700",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg border px-3 py-2.5 text-sm", tones[tone])}>
      {children}
    </div>
  );
}

const controlClass = (error?: string) =>
  cn(
    "block w-full rounded-lg border bg-white px-3 text-sm text-ink shadow-sm transition-colors",
    "focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-brand-500/30",
    error ? "border-red-400 focus:border-red-500" : "border-line focus:border-brand-500",
  );

function FieldShell({ id, label, error, hint, className, children }: {
  id: string; label: string; error?: string; hint?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">{label}</label>
      {children}
      {error ? <p id={`${id}-err`} className="text-xs text-red-600">{error}</p>
        : hint ? <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function SelectField({ label, name, error, hint, options, className, ...props }:
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    label: string; name: string; error?: string; hint?: ReactNode; options: { value: string; label: string }[];
  }) {
  const id = props.id ?? `f-${name}`;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} className={className}>
      <select id={id} name={name} aria-invalid={error ? true : undefined} className={cn(controlClass(error), "h-10")} {...props}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldShell>
  );
}

export function TextareaField({ label, name, error, hint, className, ...props }:
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; name: string; error?: string; hint?: ReactNode }) {
  const id = props.id ?? `f-${name}`;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} className={className}>
      <textarea id={id} name={name} rows={4} aria-invalid={error ? true : undefined} className={cn(controlClass(error), "py-2")} {...props} />
    </FieldShell>
  );
}

export function CheckboxField({ label, name, hint, className, ...props }:
  InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; hint?: ReactNode }) {
  const id = props.id ?? `f-${name}`;
  return (
    <div className={cn("flex items-start gap-2.5", className)}>
      <input id={id} name={name} type="checkbox" className="mt-0.5 size-4 rounded border-line accent-brand-600" {...props} />
      <div>
        <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
    </div>
  );
}
