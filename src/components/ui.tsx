"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Minus, Plus, Search, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");

const variants = {
  primary: "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
  outline: "border border-border bg-card shadow-xs hover:bg-accent",
  secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/70",
  ghost: "hover:bg-accent",
  danger: "text-destructive hover:bg-destructive/10",
};
const sizes = {
  md: "h-10 px-4 text-sm",
  sm: "h-8 px-3 text-xs",
  icon: "size-9",
};

export function buttonClass(variant: keyof typeof variants = "primary", size: keyof typeof sizes = "md") {
  return cx(
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    variants[variant],
    sizes[size],
  );
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; size?: keyof typeof sizes }) {
  return <button type={type} className={cx(buttonClass(variant, size), className)} {...props} />;
}

const control =
  "w-full rounded-md border border-border bg-card px-3 text-base shadow-xs transition-colors placeholder:text-muted-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 md:text-sm";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cx(control, "h-10", className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea rows={3} className={cx(control, "py-2", className)} {...props} />
);
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cx(control, "h-10", className)} {...props} />
);

export function Field({ label, hint, wide, children }: { label: string; hint?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <label className={cx("block min-w-0 space-y-1.5", wide && "sm:col-span-2")}>
      <span className="block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function SearchInput({ label, className, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <div className={cx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" aria-label={label} placeholder={label} className="pl-9" {...props} />
    </div>
  );
}

/** Grupo de opções em que só uma fica ativa por vez (mesmo componente do Gabinete). */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: ReactNode; count?: number; title?: string }>;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-label={option.title}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm [&_svg]:size-4"
        >
          {option.label}
          {option.count !== undefined && <span className="text-xs tabular-nums opacity-70">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

const tones = {
  neutral: "bg-muted text-muted-foreground",
  primary: "bg-secondary text-secondary-foreground",
  green: "bg-emerald-100 text-emerald-900",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
  sky: "bg-sky-100 text-sky-900",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold [&_svg]:size-3.5", tones[tone])}>
      {children}
    </span>
  );
}

export function Panel({ title, icon: Icon, action, children, className }: { title?: ReactNode; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-2xl border border-border bg-card p-4 sm:p-5", className)}>
      {title && (
        <header className="mb-4 flex min-h-8 items-center gap-2">
          {Icon && <Icon className="size-4 text-primary" aria-hidden />}
          <h2 className="mr-auto font-semibold">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
      <Icon className="mx-auto mb-3 size-8 text-muted-foreground" aria-hidden />
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Modal({
  title,
  description,
  onClose,
  footer,
  size = "md",
  children,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          // Um clique fora não pode descartar um formulário preenchido.
          onInteractOutside={(event) => event.preventDefault()}
          className={cx(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl focus:outline-none sm:max-h-[calc(100dvh-4rem)]",
            size === "sm" ? "sm:max-w-md" : size === "lg" ? "sm:max-w-4xl" : "sm:max-w-2xl",
          )}
        >
          <header className="flex items-start gap-3 border-b border-border px-4 py-4 sm:px-6">
            <div className="mr-auto min-w-0">
              <Dialog.Title className="font-semibold [overflow-wrap:anywhere]">{title}</Dialog.Title>
              {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
            </div>
            <Dialog.Close aria-label="Fechar" className={cx(buttonClass("ghost", "icon"), "-mr-2 -mt-1.5")}>
              <X />
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">{children}</div>
          {footer && (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              {footer}
            </footer>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Quantidade com botões de + e −, sem deixar passar do limite. */
export function Stepper({ value, max, onChange, label }: { value: number; max?: number; onChange: (value: number) => void; label: string }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = (next: number) => {
    const valid = Number.isInteger(next) && next >= 1 ? Math.min(next, max ?? next) : value;
    setDraft(String(valid));
    if (valid !== value) onChange(valid);
  };
  const side = "flex size-9 items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40 [&_svg]:size-4";
  return (
    <div className="inline-flex shrink-0 overflow-hidden rounded-md border border-border bg-card focus-within:ring-2 focus-within:ring-ring">
      <button type="button" className={side} aria-label={`Diminuir ${label}`} disabled={value <= 1} onClick={() => commit(value - 1)}>
        <Minus />
      </button>
      <input
        aria-label={label}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={draft}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = Number(event.target.value);
          if (Number.isInteger(next) && next >= 1 && (max === undefined || next <= max)) onChange(next);
        }}
        onBlur={() => commit(Number(draft))}
        className="no-spin h-9 w-14 border-x border-border bg-transparent text-center text-sm font-semibold tabular-nums focus:outline-none"
      />
      <button type="button" className={side} aria-label={`Aumentar ${label}`} disabled={max !== undefined && value >= max} onClick={() => commit(value + 1)}>
        <Plus />
      </button>
    </div>
  );
}
