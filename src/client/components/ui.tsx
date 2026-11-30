import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "whatsapp";

const variants: Record<Variant, string> = {
  primary: "bg-teal-800 text-white hover:bg-teal-900 active:bg-teal-950 disabled:bg-stone-400",
  secondary:
    "bg-white text-teal-900 border-2 border-teal-800 hover:bg-teal-50 active:bg-teal-100 disabled:border-stone-300 disabled:text-stone-400",
  ghost: "bg-transparent text-teal-900 hover:bg-teal-50 underline-offset-4 hover:underline disabled:text-stone-400",
  danger: "bg-red-700 text-white hover:bg-red-800 disabled:bg-stone-400",
  whatsapp: "bg-[#1f8f4e] text-white hover:bg-[#187a42] disabled:bg-stone-400",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "lg" | "xl" }) {
  const sizes = {
    md: "min-h-12 px-5 text-base",
    lg: "min-h-14 px-6 text-lg",
    xl: "min-h-20 px-8 text-xl",
  };
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-stone-200 bg-white p-5 shadow-sm ${className}`}>{children}</div>;
}

export function ErrorBox({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-950">
      <span aria-hidden="true">⚠️</span>
      <div className="flex-1">{children}</div>
      {onClose && (
        <button type="button" className="min-h-8 px-2 text-red-900" aria-label="Dismiss message" onClick={onClose}>
          ✕
        </button>
      )}
    </div>
  );
}

export function Note({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "good" }) {
  const tones = {
    info: "border-sky-200 bg-sky-50 text-sky-950",
    warn: "border-amber-300 bg-amber-50 text-amber-950",
    good: "border-emerald-300 bg-emerald-50 text-emerald-950",
  };
  return <div className={`rounded-xl border px-4 py-3 ${tones[tone]}`}>{children}</div>;
}

export function Spinner({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-teal-800 border-t-transparent" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
