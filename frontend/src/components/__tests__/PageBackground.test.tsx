import { describe, expect, it } from "vitest";
import { render, screen } from "@/test";
import { PageBackground } from "../PageBackground";

describe("PageBackground", () => {
  it("draws the illustrated background behind its content", () => {
    render(
      <PageBackground className="w-full flex-1">
        <p>Conteúdo</p>
      </PageBackground>,
    );

    const wrapper = screen.getByText("Conteúdo").parentElement as HTMLElement;
    expect(wrapper.style.backgroundImage).toContain("bg.svg");
    // jsdom normalizes "top center" to its canonical order.
    expect(wrapper.style.backgroundPosition).toBe("center top");
    expect(wrapper.style.backgroundRepeat).toBe("no-repeat");
    expect(wrapper.style.backgroundSize).toBe("cover");
    expect(wrapper).toHaveClass("w-full", "flex-1");
  });
});
