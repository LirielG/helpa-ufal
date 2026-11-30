import { describe, expect, it } from "vitest";
import { Route, Routes } from "react-router";
import userEvent from "@testing-library/user-event";
import { render, screen, signOut, within } from "@/test";
import { HomeHeader } from "../HomeHeader";

function renderHeaderAt(route: string) {
  signOut();
  return render(
    <Routes>
      <Route path="/" element={<HomeHeader />} />
      <Route path="/how-it-works" element={<HomeHeader />} />
      <Route path="/validate" element={<h1>Validador</h1>} />
    </Routes>,
    { route },
  );
}

describe("HomeHeader", () => {
  // Whoever validates a certificate usually has no account and lands on Home;
  // the footer link alone was easy to miss.
  it.each(["/", "/how-it-works"])(
    "lists Validar certificado third, before Ações, on %s and opens /validate",
    async (route) => {
      const user = userEvent.setup();
      renderHeaderAt(route);

      const nav = screen.getByRole("navigation", {
        name: "Navegação da página inicial",
      });
      const labels = within(nav)
        .getAllByRole("button")
        .map((button) => button.textContent);
      expect(labels).toEqual([
        "Sobre o Projeto",
        "Como Funciona",
        "Validar certificado",
        "Ações",
      ]);

      await user.click(
        within(nav).getByRole("button", { name: "Validar certificado" }),
      );

      expect(
        screen.getByRole("heading", { name: "Validador" }),
      ).toBeInTheDocument();
    },
  );

  it("lists Validar certificado in the mobile menu and opens /validate", async () => {
    const user = userEvent.setup();
    renderHeaderAt("/");

    await user.click(
      screen.getByRole("button", { name: "Abrir menu de navegação" }),
    );
    const mobileNav = screen.getByRole("navigation", {
      name: "Navegação mobile da página inicial",
    });
    await user.click(
      within(mobileNav).getByRole("button", { name: "Validar certificado" }),
    );

    expect(
      screen.getByRole("heading", { name: "Validador" }),
    ).toBeInTheDocument();
  });
});
