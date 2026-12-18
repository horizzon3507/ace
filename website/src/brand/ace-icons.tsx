/* @license Ícones derivados do IBM Carbon Icons (Apache-2.0, © IBM Corp.). */
import type { SVGProps } from "react";

type AceIconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & {
  readonly size?: number | string;
};

type CarbonSvgProps = AceIconProps & {
  readonly viewBox: string;
  readonly paths: readonly string[];
};

function CarbonSvg({ size = 16, viewBox, paths, ...props }: CarbonSvgProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={viewBox}
      fill="currentColor"
      {...props}
    >
      {paths.map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  );
}

export function Checkmark({ size = 16, ...props }: AceIconProps) {
  if (size === 20 || size === "20" || size === "20px") {
    return (
      <CarbonSvg
        size={size}
        viewBox="0 0 20 20"
        paths={["M8 13.2 3.6 8.8 2.7 9.7 7.1 14.1 8 15 16.5 6.5 15.6 5.6z", "M15.6 5.6 8 13.2 3.6 8.8 2.7 9.7 7.1 14.1 8 15 16.5 6.5 15.6 5.6z"]}
        {...props}
      />
    );
  }
  if (size === 24 || size === "24" || size === "24px") {
    return (
      <CarbonSvg
        size={size}
        viewBox="0 0 24 24"
        paths={["M10 15.9 4.7 10.6 3.6 11.6 8.9 16.9 10 18 20.6 7.4 19.5 6.3z"]}
        {...props}
      />
    );
  }
  return (
    <CarbonSvg
      size={size}
      viewBox="0 0 32 32"
      paths={["M13 24 4 15 5.414 13.586 13 21.171 26.586 7.586 28 9 13 24z"]}
      {...props}
    />
  );
}

export function ChevronDown({ size = 16, ...props }: AceIconProps) {
  if (size === 16 || size === "16" || size === "16px") {
    return (
      <CarbonSvg
        size={size}
        viewBox="0 0 16 16"
        paths={["M8 11 3 6 3.7 5.3 8 9.6 12.3 5.3 13 6z"]}
        {...props}
      />
    );
  }
  return (
    <CarbonSvg
      size={size}
      viewBox="0 0 32 32"
      paths={["M16 22 6 12 7.4 10.6 16 19.2 24.6 10.6 26 12z"]}
      {...props}
    />
  );
}

export function ChevronRight({ size = 16, ...props }: AceIconProps) {
  if (size === 16 || size === "16" || size === "16px") {
    return (
      <CarbonSvg
        size={size}
        viewBox="0 0 16 16"
        paths={["M11 8 6 13 5.3 12.3 9.6 8 5.3 3.7 6 3z"]}
        {...props}
      />
    );
  }
  return (
    <CarbonSvg
      size={size}
      viewBox="0 0 32 32"
      paths={["M18 16 11 23 12.4 24.4 20.8 16 12.4 7.6 11 9z"]}
      {...props}
    />
  );
}

export function Delete({ size = 16, ...props }: AceIconProps) {
  return (
    <CarbonSvg
      size={size}
      viewBox="0 0 32 32"
      paths={[
        "m29,26H12c-.2651,0-.5195-.1053-.707-.2928L2.293,16.7072c-.3906-.3906-.3906-1.0237,0-1.4143L11.293,6.2928c.1875-.1875.4419-.2928.707-.2928h17c.5522,0,1,.4478,1,1v18c0,.5522-.4478,1-1,1Zm-16.5857-2h15.5857V8h-15.5857l-8,8,8,8Z",
        "M20.4141 16 25 11.4141 23.5859 10 19 14.5859 14.4143 10 13 11.4141 17.5859 16 13 20.5859 14.4143 22 19 17.4141 23.5859 22 25 20.5859 20.4141 16z",
      ]}
      {...props}
    />
  );
}

export function Renew({ size = 16, ...props }: AceIconProps) {
  return (
    <CarbonSvg
      size={size}
      viewBox="0 0 32 32"
      paths={[
        "M12,10H6.78A11,11,0,0,1,27,16h2A13,13,0,0,0,6,7.68V4H4v8h8Z",
        "M20,22h5.22A11,11,0,0,1,5,16H3a13,13,0,0,0,23,8.32V28h2V20H20Z",
      ]}
      {...props}
    />
  );
}

export function Send({ size = 16, ...props }: AceIconProps) {
  return (
    <CarbonSvg
      size={size}
      viewBox="0 0 32 32"
      paths={["M27.45,15.11l-22-11a1,1,0,0,0-1.08.12,1,1,0,0,0-.33,1L7,16,4,26.74A1,1,0,0,0,5,28a1,1,0,0,0,.45-.11l22-11a1,1,0,0,0,0-1.78Zm-20.9,10L8.76,17H18V15H8.76L6.55,6.89,24.76,16Z"]}
      {...props}
    />
  );
}

export type AceIconComponent = (props: AceIconProps) => ReturnType<typeof CarbonSvg>;
