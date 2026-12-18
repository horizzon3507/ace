import { createIcon } from "../create-icon"

export const ReactionRoleIcon = createIcon("ReactionRoleIcon", () => (
  <>
    <path
      d="M4 7.5Q4 5 6.5 5H17.5Q20 5 20 7.5V14.5Q20 17 17.5 17H11L7 20V17H6.5Q4 17 4 14.5Z"
      fill="none"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: "var(--ace-line, currentColor)", strokeOpacity: "var(--ace-line-opacity, 1)" }}
    />
    <path
      d="M9 11H15M12 8V14"
      fill="none"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: "var(--ace-line, currentColor)", strokeOpacity: "var(--ace-line-opacity, 1)" }}
    />
  </>
))
