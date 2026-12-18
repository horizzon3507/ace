/* @license Ícones derivados do Lucide (ISC, © Lucide Contributors). */
import type { SVGProps } from "react";

type UiIconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & { readonly size?: number | string };

export function ArrowLeft({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-arrow-left ${className}` : "lucide lucide-arrow-left"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </svg>
  );
}

export function BookOpen({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-book-open ${className}` : "lucide lucide-book-open"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="M12 5v16" />
      <path d="M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z" />
    </svg>
  );
}

export function Check({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-check ${className}` : "lucide lucide-check"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function Server({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-server ${className}` : "lucide lucide-server"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <rect width="20" height="8" x="2" y="2" rx="2" ry="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" ry="2" />
      <line x1="6" x2="6.01" y1="6" y2="6" />
      <line x1="6" x2="6.01" y1="18" y2="18" />
    </svg>
  );
}

export function ChevronRight({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-chevron-right ${className}` : "lucide lucide-chevron-right"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function ChevronsUpDown({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-chevrons-up-down ${className}` : "lucide lucide-chevrons-up-down"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="m7 15 5 5 5-5" />
      <path d="m7 9 5-5 5 5" />
    </svg>
  );
}

export function Menu({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-menu ${className}` : "lucide lucide-menu"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="M4 5h16" />
      <path d="M4 12h16" />
      <path d="M4 19h16" />
    </svg>
  );
}

export function Plus({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-plus ${className}` : "lucide lucide-plus"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}

export function X({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-x ${className}` : "lucide lucide-x"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function ChevronDown({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-chevron-down ${className}` : "lucide lucide-chevron-down"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function Hash({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-hash ${className}` : "lucide lucide-hash"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <line x1="4" x2="20" y1="9" y2="9" />
      <line x1="4" x2="20" y1="15" y2="15" />
      <line x1="10" x2="8" y1="3" y2="21" />
      <line x1="16" x2="14" y1="3" y2="21" />
    </svg>
  );
}

export function Search({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-search ${className}` : "lucide lucide-search"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="m21 21-4.34-4.34" />
      <circle cx="11" cy="11" r="8" />
    </svg>
  );
}

export function Pencil({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-pencil ${className}` : "lucide lucide-pencil"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

export function Volume2({ size = 24, className, ...props }: UiIconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className ? `lucide lucide-volume-2 ${className}` : "lucide lucide-volume-2"} aria-hidden={props["aria-label"] || props["aria-labelledby"] || props.role ? undefined : true} {...props}>
      <path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" />
      <path d="M16 9a5 5 0 0 1 0 6" />
      <path d="M19.364 18.364a9 9 0 0 0 0-12.728" />
    </svg>
  );
}

