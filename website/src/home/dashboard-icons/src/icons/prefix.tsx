import { createIcon } from "../create-icon"

/** Prefixo */
export const PrefixIcon = createIcon("PrefixIcon", () => (
  <>
    <path d="M4 5.5L10.5 12L4 18.5" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--ace-line, currentColor)", strokeOpacity: "var(--ace-line-opacity, 1)" }} />
    <path d="M12.5 18.5H20" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--ace-line, currentColor)", strokeOpacity: "var(--ace-line-opacity, 1)" }} />
  </>
))

export default PrefixIcon
