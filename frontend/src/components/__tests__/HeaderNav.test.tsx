import { describe, expect, it } from "vitest";
import { render, screen, signOut, within } from "@/test";
import { HomeHeader } from "@/features/home/components/HomeHeader";
import { SiteHeader } from "../SiteHeader";

/** The desktop nav and its tabs, as one header draws them. */
function desktopNavOf(header: "home" | "site") {
  signOut();
  const { unmount, user } = render(
    header === "home" ? <HomeHeader /> : <SiteHeader />,
    { route: "/validate" },
  );
  const nav = screen.getAllByRole("navigation")[0];
  const tabs = within(nav).getAllByRole("button");
  return { nav, tabs, unmount, user };
}

// Moving from Home to the feed used to change the tabs' font size and
// spacing: both headers draw the same nav now.
describe("header navigation", () => {
  it("draws the same tabs, with the same style, on Home and on the site header", () => {
    const home = desktopNavOf("home");
    const homeNav = home.nav.className;
    const homeTabs = home.tabs.map((tab) => [tab.textContent, tab.className]);
    home.unmount();

    const site = desktopNavOf("site");

    expect(site.nav.className).toBe(homeNav);
    expect(site.tabs.map((tab) => [tab.textContent, tab.className])).toEqual(
      homeTabs,
    );
  });

  it("draws the same mobile menu items on Home and on the site header", async () => {
    const home = desktopNavOf("home");
    await home.user.click(
      screen.getByRole("button", { name: "Abrir menu de navegação" }),
    );
    const homeItems = within(screen.getAllByRole("navigation")[1])
      .getAllByRole("button")
      .map((item) => [item.textContent, item.className]);
    home.unmount();

    const site = desktopNavOf("site");
    await site.user.click(
      screen.getByRole("button", { name: "Menu de navegação" }),
    );
    const siteItems = within(screen.getAllByRole("navigation")[1])
      .getAllByRole("button")
      .map((item) => [item.textContent, item.className]);

    expect(siteItems).toEqual(homeItems);
  });
});
