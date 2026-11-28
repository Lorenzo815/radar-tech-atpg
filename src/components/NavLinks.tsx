"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV_ITEMS = [
  { href: "/", label: "Início", icon: "home", match: (path: string) => path === "/" },
  {
    href: "/eventos",
    label: "Agenda",
    icon: "calendar",
    match: (path: string) => path === "/eventos" || path.startsWith("/eventos/"),
  },
  { href: "/eventos?prazo=1&ordem=prazo", label: "Prazos", icon: "clock", match: () => false },
  { href: "/sobre", label: "Sobre os dados", icon: "info", match: (path: string) => path.startsWith("/sobre") },
] as const;

function Icon({ name }: { name: (typeof NAV_ITEMS)[number]["icon"] }) {
  const paths: Record<string, string> = {
    home: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
    calendar: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
    clock: "M12 7v5l3 2M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z",
    info: "M12 11v6M12 7.5v.01M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z",
  };
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function NavLinks({ variant }: { variant: "top" | "tabs" }) {
  const pathname = usePathname();
  return <NavList variant={variant} pathname={pathname} />;
}

/** Static version used as Suspense fallback (no active state). */
export function NavList({ variant, pathname }: { variant: "top" | "tabs"; pathname: string | null }) {
  return (
    <>
      {NAV_ITEMS.map((item) => {
        const active = pathname ? item.match(pathname) : false;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={variant === "tabs" ? `tab${active ? " is-active" : ""}` : active ? "is-active" : undefined}
            aria-current={active ? "page" : undefined}
          >
            {variant === "tabs" && <Icon name={item.icon} />}
            <span>{variant === "tabs" && item.label === "Sobre os dados" ? "Sobre" : item.label}</span>
          </Link>
        );
      })}
    </>
  );
}
