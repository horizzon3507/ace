import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

/* Ace UI — componentes próprios, sem sistema de terceiro.
   Cada peça lê os papéis --ace-* do brandkit (e os neutros da home via .ace-ui).
   Escopo: qualquer elemento com classe prefixada ace-*; estilos em ace-ui.css.
   Antes de virar base do site inteiro, o playground /uitests valida cada peça. */

export type AceButtonVariant = "primary" | "solid" | "outline" | "ghost" | "danger";
export type AceButtonSize = "sm" | "md" | "lg";

type AceButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly variant?: AceButtonVariant;
  readonly size?: AceButtonSize;
};

export function AceButton({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  ...props
}: AceButtonProps) {
  return (
    <button
      type={type}
      data-variant={variant}
      data-size={size}
      className={`ace-btn ${className}`.trim()}
      {...props}
    />
  );
}

export type AceBadgeVariant = "neutral" | "accent" | "success" | "warn" | "danger" | "outline";

export function AceBadge({
  variant = "neutral",
  className = "",
  children,
  ...props
}: { readonly variant?: AceBadgeVariant; readonly className?: string; readonly children: ReactNode } &
  Omit<React.HTMLAttributes<HTMLSpanElement>, "children">) {
  return (
    <span data-variant={variant} className={`ace-badge ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}

type AceChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> & {
  readonly pressed?: boolean;
  readonly onPressedChange?: (pressed: boolean) => void;
  readonly children: ReactNode;
};

/** Chip de filtro/seleção: aria-pressed dá o estado; o check é desenhado em CSS. */
export function AceChip({ pressed = false, onPressedChange, className = "", children, onClick, ...props }: AceChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-pressed={pressed || undefined}
      className={`ace-chip ${className}`.trim()}
      onClick={(event) => {
        onPressedChange?.(!pressed);
        onClick?.(event);
      }}
      {...props}
    >
      <span className="ace-chip-check" aria-hidden="true" />
      {children}
    </button>
  );
}

type AceSwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "children"> & {
  readonly checked?: boolean;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly label: string;
};

/** Switch com role=switch nativo do HTML (sem lib): espaço, enter e foco vêm de graça. */
export function AceSwitch({ checked = false, onCheckedChange, label, className = "", onClick, ...props }: AceSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-checked={checked || undefined}
      className={`ace-switch ${className}`.trim()}
      onClick={(event) => {
        onCheckedChange?.(!checked);
        onClick?.(event);
      }}
      {...props}
    >
      <span className="ace-switch-thumb" aria-hidden="true" />
    </button>
  );
}

type AceFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  readonly label: string;
  readonly hint?: string;
};

/** Campo rotulado: <label> de verdade, altura 40px, foco no anel da marca. */
export function AceField({ label, hint, id, className = "", ...props }: AceFieldProps) {
  const generatedId = useId();
  const inputId = id ?? `ace-field-${generatedId.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <div className={`ace-field ${className}`.trim()}>
      <label htmlFor={inputId} className="ace-field-label">
        {label}
      </label>
      <input id={inputId} className="ace-input" {...props} />
      {hint && <p className="ace-field-hint">{hint}</p>}
    </div>
  );
}

export function AceCard({
  variant = "flat",
  className = "",
  children,
  ...props
}: { readonly variant?: "flat" | "raised" | "accent"; readonly className?: string; readonly children: ReactNode } &
  React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-variant={variant} className={`ace-card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function AceCardTitle({ className = "", children, ...props }: { readonly className?: string; readonly children: ReactNode } & React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={`ace-card-title ${className}`.trim()} {...props}>
      {children}
    </h3>
  );
}

export function AceCardText({ className = "", children, ...props }: { readonly className?: string; readonly children: ReactNode } & React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`ace-card-text ${className}`.trim()} {...props}>
      {children}
    </p>
  );
}
