import { describe, expect, it, onTestFinished, vi } from "vitest";
import { Route, Routes, useNavigate } from "react-router";
import { render, screen, signIn, within } from "@/test";
import { DashboardSidebar } from "../DashboardSidebar";

function renderSidebarAt(
  route: string,
  props: React.ComponentProps<typeof DashboardSidebar> = {},
) {
  return render(
    <Routes>
      <Route path="*" element={<DashboardSidebar {...props} />} />
    </Routes>,
    { route },
  );
}

describe("DashboardSidebar", () => {
  it("renders user information and main navigation links", () => {
    const user = signIn({ fullName: "Liriel Gomes", email: "liriel@ufal.br" });
    renderSidebarAt("/dashboard", {
      profile: {
        ...user,
        registrationCode: "2026000001",
        course: "Ciência da Computação",
        cndb: null,
        totalWorkloadHours: 48,
      },
    });

    expect(screen.getByText("Liriel Gomes")).toBeInTheDocument();
    expect(screen.getByText("liriel@ufal.br")).toBeInTheDocument();
    expect(screen.getByText("Ciência da Computação")).toBeInTheDocument();
    expect(screen.getByText("Total contribuído")).toBeInTheDocument();
    expect(screen.getByText("48 horas")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Home/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ações/i })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Atividades Inscritas/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Atividades Concluídas/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Atividades Gerenciadas/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Dados Pessoais/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Certificados/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Denúncias/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ajuda/i })).toBeInTheDocument();

    // Match the exact aria-label defined on the logout button.
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument();
  });

  it("omits course and workload hours when profile data is not loaded yet", () => {
    signIn({ fullName: "Liriel Gomes", email: "liriel@ufal.br" });
    renderSidebarAt("/dashboard", { profile: null });

    expect(screen.getByText("Liriel Gomes")).toBeInTheDocument();
    expect(screen.queryByText("Ciência da Computação")).not.toBeInTheDocument();
    expect(screen.queryByText("Total contribuído")).not.toBeInTheDocument();
  });

  it("highlights the active tab based on the current route", () => {
    signIn();
    renderSidebarAt("/profile");

    const personalDataLink = screen.getByRole("link", {
      name: /Dados Pessoais/i,
    });
    expect(personalDataLink).toHaveAttribute("aria-current", "page");
  });

  it("shows Denúncias to a manager and navigates to /moderation", async () => {
    signIn({ isManager: true });
    const { user } = render(
      <Routes>
        <Route path="/moderation" element={<h1>Moderação</h1>} />
        <Route path="*" element={<DashboardSidebar />} />
      </Routes>,
      { route: "/dashboard" },
    );

    await user.click(screen.getByRole("link", { name: /Denúncias/i }));

    expect(
      screen.getByRole("heading", { name: "Moderação" }),
    ).toBeInTheDocument();
  });

  it("highlights Denúncias on the moderation route", () => {
    signIn({ isManager: true });
    renderSidebarAt("/moderation");

    expect(screen.getByRole("link", { name: /Denúncias/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("closes the mobile sidebar and opens Como Funciona when Ajuda is chosen", async () => {
    signIn();
    const onCloseMobile = vi.fn();
    const { user } = render(
      <Routes>
        <Route path="/how-it-works" element={<h1>Como Funciona</h1>} />
        <Route
          path="*"
          element={
            <DashboardSidebar isOpenMobile onCloseMobile={onCloseMobile} />
          }
        />
      </Routes>,
      { route: "/dashboard" },
    );

    await user.click(
      within(screen.getByRole("dialog")).getByRole("link", {
        name: /Ajuda/i,
      }),
    );

    expect(onCloseMobile).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("heading", { name: "Como Funciona" }),
    ).toBeInTheDocument();
  });

  it("highlights only Ajuda on /how-it-works", () => {
    signIn({ isManager: true });
    renderSidebarAt("/how-it-works");

    const aside = screen.getByRole("complementary", {
      name: "Menu lateral do usuário",
    });
    const current = within(aside)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current).toEqual([
      within(aside).getByRole("link", { name: /Ajuda/i }),
    ]);
  });

  it("links the avatar and name block to /profile", async () => {
    signIn({ fullName: "Liriel Gomes", email: "liriel@ufal.br" });
    const { user } = render(
      <Routes>
        <Route path="/profile" element={<h1>Perfil</h1>} />
        <Route path="*" element={<DashboardSidebar />} />
      </Routes>,
      { route: "/dashboard" },
    );

    const link = screen.getByRole("link", { name: "Abrir meu perfil" });
    expect(link).toHaveAttribute("href", "/profile");

    await user.click(link);

    expect(screen.getByRole("heading", { name: "Perfil" })).toBeInTheDocument();
  });

  it("opens the profile link with the keyboard", async () => {
    signIn();
    const { user } = render(
      <Routes>
        <Route path="/profile" element={<h1>Perfil</h1>} />
        <Route path="*" element={<DashboardSidebar />} />
      </Routes>,
      { route: "/dashboard" },
    );

    screen.getByRole("link", { name: "Abrir meu perfil" }).focus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("heading", { name: "Perfil" })).toBeInTheDocument();
  });

  it("closes the mobile sidebar when the profile link is clicked", async () => {
    signIn();
    const onCloseMobile = vi.fn();
    const { user } = renderSidebarAt("/dashboard", {
      isOpenMobile: true,
      onCloseMobile,
    });

    const drawer = screen.getByRole("dialog");
    await user.click(
      within(drawer).getByRole("link", { name: "Abrir meu perfil" }),
    );

    expect(onCloseMobile).toHaveBeenCalledTimes(1);
  });

  it("navigates to /my-activities with correct filters when clicking action subitems", async () => {
    signIn();
    const { user } = render(
      <Routes>
        <Route path="/my-activities" element={<h1>Minhas Atividades</h1>} />
        <Route path="*" element={<DashboardSidebar />} />
      </Routes>,
      { route: "/dashboard" },
    );

    await user.click(
      screen.getByRole("link", { name: /Atividades Inscritas/i }),
    );
    expect(
      screen.getByRole("heading", { name: "Minhas Atividades" }),
    ).toBeInTheDocument();
  });

  it("navigates to /my-certificates when clicking Meus certificados", async () => {
    signIn();
    const { user } = render(
      <Routes>
        <Route path="/my-certificates" element={<h1>Certificados</h1>} />
        <Route path="*" element={<DashboardSidebar />} />
      </Routes>,
      { route: "/dashboard" },
    );

    await user.click(screen.getByRole("link", { name: /Certificados/i }));
    expect(
      screen.getByRole("heading", { name: "Certificados" }),
    ).toBeInTheDocument();
  });

  it("closes the mobile drawer when choosing Meus certificados", async () => {
    signIn();
    const onCloseMobile = vi.fn();
    const { user } = renderSidebarAt("/dashboard", {
      isOpenMobile: true,
      onCloseMobile,
    });

    await user.click(
      within(screen.getByRole("dialog")).getByRole("link", {
        name: /Certificados/i,
      }),
    );

    expect(onCloseMobile).toHaveBeenCalledTimes(1);
  });

  it("highlights only Meus certificados on /my-certificates", () => {
    signIn({ isManager: true });
    renderSidebarAt("/my-certificates");

    const aside = screen.getByRole("complementary", {
      name: "Menu lateral do usuário",
    });
    const current = within(aside)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current).toEqual([
      within(aside).getByRole("link", { name: /Certificados/i }),
    ]);
    expect(within(aside).getByRole("button", { name: "Ações" })).toHaveClass(
      "text-[#44474E]",
    );
  });

  it("leaves Meus certificados off on /my-activities?filter=completed", () => {
    signIn();
    renderSidebarAt("/my-activities?filter=completed");

    const aside = screen.getByRole("complementary", {
      name: "Menu lateral do usuário",
    });
    expect(
      within(aside).getByRole("link", { name: /Certificados/i }),
    ).not.toHaveAttribute("aria-current");
    expect(
      within(aside).getByRole("link", { name: "Atividades Concluídas" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("highlights Ações and the active subitem on /my-activities?filter=completed", () => {
    signIn();
    renderSidebarAt("/my-activities?filter=completed");

    expect(
      screen.getByRole("link", { name: /Atividades Concluídas/i }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("link", { name: /Atividades Inscritas/i }),
    ).not.toHaveAttribute("aria-current");
  });

  it("gives every navigation item the address of its page", () => {
    signIn({ isManager: true });
    renderSidebarAt("/dashboard");

    const aside = screen.getByRole("complementary", {
      name: "Menu lateral do usuário",
    });
    const hrefs = Object.fromEntries(
      [
        "Home",
        "Atividades Inscritas",
        "Atividades Concluídas",
        "Atividades Gerenciadas",
        "Dados Pessoais",
        "Meus certificados",
        "Denúncias",
        "Ajuda",
      ].map((name) => [
        name,
        within(aside).getByRole("link", { name }).getAttribute("href"),
      ]),
    );

    expect(hrefs).toEqual({
      Home: "/dashboard",
      "Atividades Inscritas": "/my-activities?filter=enrolled",
      "Atividades Concluídas": "/my-activities?filter=completed",
      "Atividades Gerenciadas": "/my-activities?filter=managed",
      "Dados Pessoais": "/profile",
      "Meus certificados": "/my-certificates",
      Denúncias: "/moderation",
      Ajuda: "/how-it-works",
    });
  });

  it("keeps Ações and Sair as buttons", () => {
    signIn();
    renderSidebarAt("/dashboard");

    const aside = screen.getByRole("complementary", {
      name: "Menu lateral do usuário",
    });
    expect(
      within(aside).getByRole("button", { name: "Ações" }),
    ).toBeInTheDocument();
    expect(
      within(aside).getByRole("button", { name: "Sair" }),
    ).toBeInTheDocument();
  });

  it.each(["Control", "Meta", "Shift", "Alt"])(
    "keeps the mobile drawer open when an item is %s-clicked",
    async (modifier) => {
      signIn();
      // A modified click is left to the browser; jsdom can't open another
      // document, so the default action is cancelled after the router's handler.
      const cancelDefault = (event: Event) => event.preventDefault();
      document.addEventListener("click", cancelDefault);
      onTestFinished(() =>
        document.removeEventListener("click", cancelDefault),
      );
      const onCloseMobile = vi.fn();
      const { user } = renderSidebarAt("/dashboard", {
        isOpenMobile: true,
        onCloseMobile,
      });

      const link = within(screen.getByRole("dialog")).getByRole("link", {
        name: /Certificados/i,
      });
      await user.keyboard(`{${modifier}>}`);
      await user.click(link);
      await user.keyboard(`{/${modifier}}`);

      expect(onCloseMobile).not.toHaveBeenCalled();
    },
  );

  it("keeps the mobile drawer open when the profile link is opened in a new tab", async () => {
    signIn();
    const cancelDefault = (event: Event) => event.preventDefault();
    document.addEventListener("click", cancelDefault);
    onTestFinished(() => document.removeEventListener("click", cancelDefault));
    const onCloseMobile = vi.fn();
    const { user } = renderSidebarAt("/dashboard", {
      isOpenMobile: true,
      onCloseMobile,
    });

    await user.keyboard("{Meta>}");
    await user.click(
      within(screen.getByRole("dialog")).getByRole("link", {
        name: "Abrir meu perfil",
      }),
    );
    await user.keyboard("{/Meta}");

    expect(onCloseMobile).not.toHaveBeenCalled();
  });

  it("replaces the history entry when switching lists inside /my-activities", async () => {
    signIn();
    function GoBack() {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate(-1)}>
          Voltar
        </button>
      );
    }
    const { user } = render(
      <Routes>
        <Route
          path="*"
          element={
            <>
              <DashboardSidebar />
              <GoBack />
            </>
          }
        />
      </Routes>,
      { route: "/dashboard" },
    );

    await user.click(
      screen.getByRole("link", { name: "Atividades Inscritas" }),
    );
    await user.click(
      screen.getByRole("link", { name: "Atividades Concluídas" }),
    );
    await user.click(screen.getByRole("button", { name: "Voltar" }));

    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
