import { useState, useEffect } from "react";
import { Button } from "@/components/Button";
import { useLocation, useNavigate } from "react-router";
import { Menu, X } from "lucide-react";
import { HeaderLogo } from "@/components/HeaderLogo";
import { HeaderNavMenu, HeaderNavTabs } from "@/components/HeaderNav";

export function HomeHeader() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenuOpen]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsMobileMenuOpen(false);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const handleTabClick = (path: string) => {
    setIsMobileMenuOpen(false);

    // Another page opens at the top on its own; the one already open is
    // brought back up, as the tabs did before they had routes.
    if (path === pathname) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    navigate(path);
  };

  return (
    <header className="bg-white border-b border-gray-100 sticky top-0 z-50">
      <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-12 h-16 md:h-[80px] flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => handleTabClick("/")}
          className="shrink-0 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] focus-visible:ring-offset-2"
          aria-label="Ir para o início"
        >
          <HeaderLogo />
        </button>

        <HeaderNavTabs
          label="Navegação da página inicial"
          onSelect={handleTabClick}
        />

        <div className="hidden md:flex items-center gap-2 lg:gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate("/login")}
          >
            Entrar
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => navigate("/register")}
          >
            Cadastrar-se
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen((prev) => !prev)}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-navigation-menu"
          aria-label={
            isMobileMenuOpen
              ? "Fechar menu de navegação"
              : "Abrir menu de navegação"
          }
          className="md:hidden p-2.5 rounded-lg text-[#000A1E] hover:bg-gray-100 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A]"
        >
          {isMobileMenuOpen ? (
            <X className="size-6" />
          ) : (
            <Menu className="size-6" />
          )}
        </button>
      </div>

      {isMobileMenuOpen && (
        <div
          id="mobile-navigation-menu"
          className="md:hidden bg-white border-t border-gray-100 px-4 pt-3 pb-6 shadow-lg flex flex-col gap-4 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <HeaderNavMenu
            label="Navegação mobile da página inicial"
            onSelect={handleTabClick}
          />

          <div className="h-px bg-gray-100" />

          <div className="flex flex-col sm:flex-row gap-3 px-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setIsMobileMenuOpen(false);
                navigate("/login");
              }}
              className="w-full"
            >
              Entrar
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setIsMobileMenuOpen(false);
                navigate("/register");
              }}
              className="w-full"
            >
              Cadastrar-se
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
