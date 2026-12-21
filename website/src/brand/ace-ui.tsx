import { navigateGroup, useRepeatPress, useSwitchDrag } from "./ace-ui/behaviors";
import { Checkmark, ChevronDown, type AceIconComponent } from "@/brand/ace-icons";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";


type AceIconGlyph = AceIconComponent;

type AceIconProps = Omit<ComponentProps<AceIconComponent>, "size"> & {
  readonly icon: AceIconGlyph;
  readonly size?: 12 | 16 | 20 | 24 | 32;
  readonly label?: string;
};

export function AceIcon({ icon: Glyph, size = 16, label, className = "", ...props }: AceIconProps) {
  return (
    <Glyph
      size={size}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      className={`ace-icon ${className}`.trim()}
      {...props}
    />
  );
}

function AceSpinner({ size = 16, className = "" }: { readonly size?: number; readonly className?: string }) {
  return (
    <svg
      data-slot="spinner"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`ace-spinner ${className}`.trim()}
    >
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M8 2a6 6 0 0 1 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

type AceButtonVariant = "primary" | "solid" | "outline" | "ghost" | "danger";
type AceButtonSize = "sm" | "md" | "lg";

type AceButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly variant?: AceButtonVariant;
  readonly size?: AceButtonSize;
  readonly pending?: boolean;
  readonly icon?: ReactNode;
};

export function AceButton({
  variant = "primary",
  size = "md",
  pending,
  icon,
  disabled,
  type = "button",
  className = "",
  children,
  ...props
}: AceButtonProps) {
  const content = typeof children === "string" ? <span className="ace-btn-text">{children}</span> : children;
  const busy = pending === true;
  return (
    <button
      type={type}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-disabled={disabled || busy ? "" : undefined}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={`ace-btn ${className}`.trim()}
      {...props}
    >
      {pending === undefined ? (
        <>
          {icon}
          {content}
        </>
      ) : (
        <span className="ace-btn-stack">
          <span className="ace-btn-label" data-pending={pending ? "" : undefined}>
            {icon}
            {content}
          </span>
          <span className="ace-btn-pending" aria-hidden="true" data-idle={pending ? undefined : ""}>
            <AceSpinner />
            {content}
          </span>
        </span>
      )}
    </button>
  );
}

type AceBadgeVariant = "neutral" | "accent" | "success" | "warn" | "danger" | "outline";

export function AceBadge({
  variant = "neutral",
  className = "",
  children,
  ...props
}: { readonly variant?: AceBadgeVariant; readonly className?: string; readonly children: ReactNode } &
  Omit<HTMLAttributes<HTMLSpanElement>, "children">) {
  return (
    <span data-slot="badge" data-variant={variant} className={`ace-badge ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}

type AceChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "children"> & {
  readonly pressed?: boolean;
  readonly onPressedChange?: (pressed: boolean) => void;
  readonly indicator?: "glyph" | "icon";
  readonly children?: ReactNode;
};

export function AceChip({
  pressed,
  onPressedChange,
  indicator = "icon",
  className = "",
  children,
  onClick,
  disabled,
  ...props
}: AceChipProps) {
  const [internal, setInternal] = useState(false);
  const active = pressed ?? internal;
  return (
    <button
      type="button"
      data-slot="chip"
      data-indicator={indicator}
      data-pressed={active ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      aria-pressed={active}
      disabled={disabled}
      className={`ace-chip ${className}`.trim()}
      onClick={(event) => {
        const next = !active;
        if (pressed === undefined) setInternal(next);
        onPressedChange?.(next);
        onClick?.(event);
      }}
      {...props}
    >
      {indicator === "icon" ? (
        <AceIcon icon={Checkmark} size={16} className="ace-chip-icon" />
      ) : (
        <span className="ace-chip-check" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}

type AceSwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "children"> & {
  readonly checked?: boolean;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly label?: string;
};

export function AceSwitch({
  checked,
  onCheckedChange,
  label,
  className = "",
  onClick,
  disabled,
  ...props
}: AceSwitchProps) {
  const [internal, setInternal] = useState(false);
  const active = checked ?? internal;
  const change = (next: boolean) => {
    if (disabled || active === next) return;
    if (checked === undefined) setInternal(next);
    onCheckedChange?.(next);
  };
  const drag = useSwitchDrag(change);
  return (
    <button
      type="button"
      role="switch"
      data-slot="switch"
      aria-checked={active}
      aria-label={props["aria-label"] ?? label}
      data-checked={active ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      disabled={disabled}
      className={`ace-switch ${className}`.trim()}
      onClick={(event) => {
        change(!active);
        onClick?.(event);
      }}
      {...drag}
      {...props}
    >
      <span data-slot="switch-thumb" className="ace-switch-thumb" aria-hidden="true" />
    </button>
  );
}

type AceFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  readonly label: string;
  readonly hint?: string;
};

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

type AceFieldContextValue = {
  readonly id: string;
  readonly descriptionId: string;
  readonly name?: string;
  readonly hasDescription: boolean;
  readonly setHasDescription: (value: boolean) => void;
};

const AceFieldContext = createContext<AceFieldContextValue | null>(null);

export function AceFieldGroup({
  name,
  className = "",
  children,
  ...props
}: { readonly name?: string; readonly className?: string; readonly children: ReactNode } &
  Omit<HTMLAttributes<HTMLDivElement>, "children">) {
  const base = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = `ace-field-${base}`;
  const [hasDescription, setHasDescription] = useState(false);
  return (
    <AceFieldContext.Provider value={{ id, descriptionId: `${id}-description`, name, hasDescription, setHasDescription }}>
      <div data-slot="field" className={`ace-field-group ${className}`.trim()} {...props}>
        {children}
      </div>
    </AceFieldContext.Provider>
  );
}

export function AceFieldLabel({ className = "", ...props }: HTMLAttributes<HTMLLabelElement>) {
  const field = useContext(AceFieldContext);
  return (
    <label
      htmlFor={field?.id}
      data-slot="field-label"
      className={`ace-field-label ${className}`.trim()}
      {...props}
    />
  );
}

export function AceFieldDescription({ className = "", ...props }: HTMLAttributes<HTMLParagraphElement>) {
  const field = useContext(AceFieldContext);
  const register = field?.setHasDescription;
  useEffect(() => {
    register?.(true);
    return () => register?.(false);
  }, [register]);
  return (
    <p
      id={field?.descriptionId}
      data-slot="field-description"
      className={`ace-field-description ${className}`.trim()}
      {...props}
    />
  );
}

type AceInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  readonly onValueChange?: (value: string) => void;
};

export function AceInput({
  className = "",
  type = "text",
  onChange,
  onValueChange,
  ...props
}: AceInputProps) {
  const field = useContext(AceFieldContext);
  return (
    <input
      data-slot="input"
      id={props.id ?? field?.id}
      name={props.name ?? field?.name}
      aria-describedby={props["aria-describedby"] ?? (field?.hasDescription ? field.descriptionId : undefined)}
      type={type}
      className={`ace-input ${className}`.trim()}
      onChange={(event) => {
        onChange?.(event);
        onValueChange?.(event.currentTarget.value);
      }}
      {...props}
    />
  );
}

type AceCardVariant = "flat" | "raised" | "accent" | "outline" | "surface";

export function AceCard({
  variant = "flat",
  className = "",
  children,
  ...props
}: { readonly variant?: AceCardVariant; readonly className?: string; readonly children: ReactNode } &
  HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="card" data-variant={variant} className={`ace-card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function AceCardHeader({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-header" className={`ace-card-header ${className}`.trim()} {...props} />;
}

export function AceCardTitle({
  className = "",
  children,
  ...props
}: { readonly className?: string; readonly children: ReactNode } & HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 data-slot="card-title" className={`ace-card-title ${className}`.trim()} {...props}>
      {children}
    </h3>
  );
}

export function AceCardDescription({
  className = "",
  children,
  ...props
}: { readonly className?: string; readonly children: ReactNode } & HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p data-slot="card-description" className={`ace-card-description ${className}`.trim()} {...props}>
      {children}
    </p>
  );
}

export function AceCardText({
  className = "",
  children,
  ...props
}: { readonly className?: string; readonly children: ReactNode } & HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`ace-card-text ${className}`.trim()} {...props}>
      {children}
    </p>
  );
}

export function AceCardContent({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-content" className={`ace-card-content ${className}`.trim()} {...props} />;
}

export function AceCardFooter({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-footer" className={`ace-card-footer ${className}`.trim()} {...props} />;
}

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
const firstGrapheme = (word: string) =>
  segmenter
    ? (segmenter.segment(word)[Symbol.iterator]().next().value?.segment ?? "")
    : (Array.from(word)[0] ?? "");
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => firstGrapheme(word).toLocaleUpperCase())
    .join("");

type AceAvatarSize = "xs" | "sm" | "md" | "lg";

type AceAvatarProps = HTMLAttributes<HTMLSpanElement> & {
  readonly src?: string;
  readonly name: string;
  readonly size?: AceAvatarSize;
};

export function AceAvatar({ className = "", size = "md", src, name, ...props }: AceAvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  return (
    <span
      data-slot="avatar"
      data-size={size}
      className={`ace-avatar ${className}`.trim()}
      {...props}
    >
      {src && !failed ? (
        <img src={src} alt={name} className="ace-avatar-image" onError={() => setFailed(true)} />
      ) : (
        <span role="img" aria-label={name} className="ace-avatar-fallback">
          {initials(name)}
        </span>
      )}
    </span>
  );
}

type AceAccordionProps = Omit<HTMLAttributes<HTMLDivElement>, "defaultValue"> & {
  readonly defaultValue?: string;
  readonly value?: string | null;
  readonly onValueChange?: (value: string | null) => void;
  readonly children: ReactNode;
};

type AceAccordionRootContext = {
  readonly openValue: string | null;
  readonly toggle: (value: string) => void;
};

type AceAccordionItemContext = {
  readonly value: string;
  readonly open: boolean;
  readonly toggle: () => void;
  readonly panelId: string;
};

const AceAccordionContext = createContext<AceAccordionRootContext | null>(null);
const AceAccordionItemContext = createContext<AceAccordionItemContext | null>(null);

export function AceAccordion({
  defaultValue,
  value,
  onValueChange,
  className = "",
  children,
  ...props
}: AceAccordionProps) {
  const [internal, setInternal] = useState<string | null>(defaultValue ?? null);
  const openValue = value === undefined ? internal : value;
  const toggle = (item: string) => {
    const next = openValue === item ? null : item;
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };
  return (
    <AceAccordionContext.Provider value={{ openValue, toggle }}>
      <div data-slot="accordion" className={`ace-accordion ${className}`.trim()} {...props}>
        {children}
      </div>
    </AceAccordionContext.Provider>
  );
}

export function AceAccordionItem({
  value,
  className = "",
  children,
  ...props
}: { readonly value: string; readonly className?: string; readonly children: ReactNode } &
  Omit<HTMLAttributes<HTMLDivElement>, "children">) {
  const ctx = useContext(AceAccordionContext);
  const open = ctx?.openValue === value;
  const panelId = `ace-accordion-panel-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <AceAccordionItemContext.Provider value={{ value, open, toggle: () => ctx?.toggle(value), panelId }}>
      <div
        data-slot="accordion-item"
        data-open={open ? "" : undefined}
        className={`ace-accordion-item ${className}`.trim()}
        {...props}
      >
        {children}
      </div>
    </AceAccordionItemContext.Provider>
  );
}

export function AceAccordionTrigger({
  className = "",
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const item = useContext(AceAccordionItemContext);
  return (
    <h3 className="ace-accordion-header">
      <button
        type="button"
        onKeyDown={event => navigateGroup(event, ".ace-accordion", ".ace-accordion-trigger:enabled")}
        data-slot="accordion-trigger"
        data-panel-open={item?.open ? "" : undefined}
        aria-expanded={item?.open ?? false}
        aria-controls={item?.panelId}
        className={`ace-accordion-trigger ${className}`.trim()}
        onClick={(event) => {
          item?.toggle();
          onClick?.(event);
        }}
        {...props}
      >
        {children}
        <AceIcon icon={ChevronDown} size={20} className="ace-accordion-chevron" />
      </button>
    </h3>
  );
}

export function AceAccordionContent({
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const item = useContext(AceAccordionItemContext);
  const open = item?.open ?? false;
  return (
    <div
      id={item?.panelId}
      data-slot="accordion-content"
      data-open={open ? "" : undefined}
      aria-hidden={!open}
      inert={open ? undefined : true}
      className={`ace-accordion-content ${className}`.trim()}
      {...props}
    >
      <div className="ace-accordion-content-inner">
        <div className="ace-accordion-content-body">{children}</div>
      </div>
    </div>
  );
}

type AceSegmentedProps = Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "defaultValue"> & {
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly size?: "sm" | "md";
  readonly fill?: boolean;
  readonly name?: string;
  readonly children: ReactNode;
};

type AceSegmentedContext = {
  readonly value: string;
  readonly select: (value: string) => void;
  readonly name: string;
};

const AceSegmentedContext = createContext<AceSegmentedContext | null>(null);

export function AceSegmented({
  value,
  defaultValue = "",
  onValueChange,
  size = "md",
  fill,
  name,
  className = "",
  children,
  ...props
}: AceSegmentedProps) {
  const [internal, setInternal] = useState(defaultValue);
  const current = value ?? internal;
  const generatedId = useId();
  const groupName = name ?? `ace-segmented-${generatedId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const select = (next: string) => {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };
  return (
    <AceSegmentedContext.Provider value={{ value: current, select, name: groupName }}>
      <div
        role="radiogroup"
        data-slot="segmented"
        data-size={size}
        data-fill={fill ? "" : undefined}
        className={`ace-segmented ${className}`.trim()}
        {...props}
      >
        {children}
      </div>
    </AceSegmentedContext.Provider>
  );
}

type AceSegmentedItemProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  readonly value: string;
  readonly children: ReactNode;
};

export function AceSegmentedItem({
  value,
  disabled,
  className = "",
  children,
  ...props
}: AceSegmentedItemProps) {
  const ctx = useContext(AceSegmentedContext);
  const checked = ctx?.value === value;
  return (
    <label
      data-slot="segmented-item"
      data-checked={checked ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      className={`ace-segmented-item ${className}`.trim()}
    >
      <input
        type="radio"
        className="ace-segmented-input"
        onKeyDown={event => navigateGroup(event, ".ace-segmented", ".ace-segmented-input:enabled", true)}
        name={ctx?.name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          if (event.currentTarget.checked) ctx?.select(value);
        }}
        {...props}
      />
      {typeof children === "string" ? <span className="ace-segmented-item-text">{children}</span> : children}
    </label>
  );
}

type AceSeparatorProps = HTMLAttributes<HTMLDivElement> & {
  readonly orientation?: "horizontal" | "vertical";
  readonly decorative?: boolean;
};

export function AceSeparator({
  className = "",
  orientation = "horizontal",
  decorative,
  ...props
}: AceSeparatorProps) {
  return (
    <div
      data-slot="separator"
      data-orientation={orientation}
      role={decorative ? "none" : "separator"}
      aria-orientation={decorative ? undefined : orientation}
      className={`ace-separator ${className}`.trim()}
      {...props}
    />
  );
}

export function AceNumberInput({ label, value, min, max, disabled, onValueChange, id }: {
  label: string;
  value: number | "";
  min: number;
  max: number;
  disabled?: boolean;
  id?: string;
  onValueChange: (value: string) => void;
}) {
  const adjust = (step: number) => {
    const next = value === "" ? min : Math.floor(value) + step;
    onValueChange(String(Math.max(min, Math.min(max, next))));
  };
  const atMin = Boolean(disabled || (value !== "" && value <= min));
  const atMax = Boolean(disabled || (value !== "" && value >= max));
  const decrease = useRepeatPress(() => adjust(-1), atMin);
  const increase = useRepeatPress(() => adjust(1), atMax);
  return (
    <div className="ace-number">
      <AceInput {...(id ? { id } : {})} type="number" inputMode="numeric" min={min} max={max}
        disabled={disabled} value={value} onValueChange={onValueChange} />
      <div className="ace-number-actions">
        <button type="button" aria-label={`Diminuir ${label}`}
          disabled={atMin} {...decrease}>−</button>
        <button type="button" aria-label={`Aumentar ${label}`}
          disabled={atMax} {...increase}>+</button>
      </div>
    </div>
  );
}
