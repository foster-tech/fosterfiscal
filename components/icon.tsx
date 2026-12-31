import type { SVGProps } from "react";

export type IconName =
  | "box" | "layers" | "arrow" | "check" | "chevron" | "code" | "dashboard" | "document"
  | "eye" | "key" | "logout" | "menu" | "palette" | "plus" | "search"
  | "settings" | "shield" | "spark" | "user" | "x";

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...props}>
      {name === "box" && <path {...common} d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5" />}
      {name === "layers" && <path {...common} d="M2 7l10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5" />}
      {name === "arrow" && <><path {...common} d="M5 12h14M14 7l5 5-5 5" /></>}
      {name === "check" && <><path {...common} d="m5 12 4 4L19 6" /></>}
      {name === "chevron" && <><path {...common} d="m9 18 6-6-6-6" /></>}
      {name === "code" && <><path {...common} d="m8 9-3 3 3 3M16 9l3 3-3 3M14 5l-4 14" /></>}
      {name === "dashboard" && <><rect {...common} x="3" y="3" width="7" height="7" rx="2" /><rect {...common} x="14" y="3" width="7" height="7" rx="2" /><rect {...common} x="3" y="14" width="7" height="7" rx="2" /><rect {...common} x="14" y="14" width="7" height="7" rx="2" /></>}
      {name === "document" && <><path {...common} d="M7 3h7l4 4v14H7z" /><path {...common} d="M14 3v5h5M10 12h5M10 16h5" /></>}
      {name === "eye" && <><path {...common} d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" /><circle {...common} cx="12" cy="12" r="2.5" /></>}
      {name === "key" && <><circle {...common} cx="8" cy="15" r="4" /><path {...common} d="m11 12 8-8M15 8l3 3M17 6l2 2" /></>}
      {name === "logout" && <><path {...common} d="M10 5H5v14h5M14 8l4 4-4 4M8 12h10" /></>}
      {name === "menu" && <><path {...common} d="M4 7h16M4 12h16M4 17h16" /></>}
      {name === "palette" && <><path {...common} d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h4a5 5 0 0 0 5-5c0-2.8-4-5-9-5Z" /><circle fill="currentColor" cx="7.5" cy="9" r="1" /><circle fill="currentColor" cx="11" cy="6.5" r="1" /><circle fill="currentColor" cx="15" cy="7.5" r="1" /></>}
      {name === "plus" && <><path {...common} d="M12 5v14M5 12h14" /></>}
      {name === "search" && <><circle {...common} cx="11" cy="11" r="7" /><path {...common} d="m16 16 5 5" /></>}
      {name === "settings" && <><circle {...common} cx="12" cy="12" r="3" /><path {...common} d="M19 13.5v-3l-2-.7a7 7 0 0 0-.7-1.7l.9-1.9-2.1-2.1-1.9.9a7 7 0 0 0-1.7-.7l-.7-2h-3l-.7 2a7 7 0 0 0-1.7.7l-1.9-.9-2.1 2.1.9 1.9a7 7 0 0 0-.7 1.7l-2 .7v3l2 .7a7 7 0 0 0 .7 1.7l-.9 1.9 2.1 2.1 1.9-.9a7 7 0 0 0 1.7.7l.7 2h3l.7-2a7 7 0 0 0 1.7-.7l1.9.9 2.1-2.1-.9-1.9a7 7 0 0 0 .7-1.7Z" /></>}
      {name === "shield" && <><path {...common} d="M12 3 5 6v5c0 4.6 2.8 8.3 7 10 4.2-1.7 7-5.4 7-10V6z" /><path {...common} d="m9 12 2 2 4-5" /></>}
      {name === "spark" && <><path {...common} d="m12 3 1.2 4.3L17.5 9l-4.3 1.7L12 15l-1.2-4.3L6.5 9l4.3-1.7zM18.5 15l.7 2.3 2.3.7-2.3.7-.7 2.3-.7-2.3-2.3-.7 2.3-.7z" /></>}
      {name === "user" && <><circle {...common} cx="12" cy="8" r="4" /><path {...common} d="M4 21c.8-4.2 3.5-6 8-6s7.2 1.8 8 6" /></>}
      {name === "x" && <><path {...common} d="m6 6 12 12M18 6 6 18" /></>}
    </svg>
  );
}
