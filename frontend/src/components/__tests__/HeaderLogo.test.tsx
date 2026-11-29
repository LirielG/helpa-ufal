import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { render, screen, signIn, signOut } from "@/test";
import { Navbar } from "../Navbar";
import { HomeHeader } from "@/features/home/components/HomeHeader";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { CertificateValidation } from "@/pages/CertificateValidation";

const HEADER_LOGO_SIZE = "h-8 sm:h-9 md:h-10";

// The header comes first on every screen; the validator's footer has its own logo.
function headerLogo() {
  return screen.getAllByAltText("helpa")[0];
}

describe("header logo", () => {
  // Moving from Home to Login used to make the logo grow: every header
  // draws it at the same size now.
  it.each<[string, () => ReactElement, string, "visitor" | "signed-in"]>([
    ["Navbar (auth screens, 404)", () => <Navbar />, "/login", "visitor"],
    [
      "certificate validation",
      () => <CertificateValidation />,
      "/validate",
      "visitor",
    ],
    ["Home header", () => <HomeHeader />, "/", "visitor"],
    [
      "dashboard header for a visitor",
      () => <DashboardHeader />,
      "/dashboard",
      "visitor",
    ],
    [
      "dashboard header for a signed-in user",
      () => <DashboardHeader onToggleSidebar={() => {}} />,
      "/dashboard",
      "signed-in",
    ],
  ])("has the shared size in the %s", (_, ui, route, viewer) => {
    if (viewer === "visitor") signOut();
    else signIn();

    render(ui(), { route });

    const logo = headerLogo();
    for (const size of HEADER_LOGO_SIZE.split(" ")) {
      expect(logo).toHaveClass(size);
    }
    expect(logo).not.toHaveClass("md:h-12");
  });

  it.each([
    ["Navbar", () => <Navbar />],
    ["certificate validation", () => <CertificateValidation />],
  ])("still leads Home in the %s", (_, ui) => {
    signOut();
    render(ui(), { route: "/validate" });

    expect(
      screen.getByRole("link", { name: "Ir para a página inicial do Helpa" }),
    ).toHaveAttribute("href", "/");
  });
});
