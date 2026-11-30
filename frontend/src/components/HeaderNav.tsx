import { useLocation } from "react-router";

const HEADER_NAV_ITEMS = [
  { label: "Sobre o Projeto", path: "/" },
  { label: "Como Funciona", path: "/how-it-works" },
  { label: "Validar certificado", path: "/validate" },
  { label: "Ações", path: "/dashboard" },
] as const;

interface HeaderNavProps {
  /** Names the nav for screen readers; each header has its own. */
  label: string;
  onSelect: (path: string) => void;
}

function useIsActive() {
  const { pathname } = useLocation();
  return (path: string) =>
    path === "/" ? pathname === "/" : pathname.startsWith(path);
}

/**
 * The visitor's tabs, from md up. Home and the site header both draw them
 * here, so moving between those pages never changes their size or spacing.
 */
export function HeaderNavTabs({ label, onSelect }: HeaderNavProps) {
  const isActive = useIsActive();

  return (
    <nav
      aria-label={label}
      className="hidden md:flex items-center gap-6 lg:gap-8 xl:gap-10"
    >
      {HEADER_NAV_ITEMS.map((item) => {
        const active = isActive(item.path);
        return (
          <button
            key={item.path}
            type="button"
            onClick={() => onSelect(item.path)}
            aria-current={active ? "page" : undefined}
            className={`py-1 text-sm lg:text-[15px] xl:text-[16px] leading-[17px] tracking-[0.5px] font-medium rounded transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] focus-visible:ring-offset-4 ${
              active
                ? "text-[#00579A] font-semibold"
                : "text-[#44474E] hover:text-[#00579A]"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

/** The same tabs as a list, for the mobile menu below md. */
export function HeaderNavMenu({ label, onSelect }: HeaderNavProps) {
  const isActive = useIsActive();

  return (
    <nav aria-label={label} className="flex flex-col gap-1">
      {HEADER_NAV_ITEMS.map((item) => {
        const active = isActive(item.path);
        return (
          <button
            key={item.path}
            type="button"
            onClick={() => onSelect(item.path)}
            aria-current={active ? "page" : undefined}
            className={`w-full text-left px-4 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
              active
                ? "bg-[#D6E3FF]/40 text-[#00579A] font-semibold"
                : "text-[#44474E] hover:bg-gray-50 hover:text-[#00579A]"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
