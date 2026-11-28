import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@/test/render";
import { ConfirmFormatModal } from "../components/ConfirmFormatModal";

describe("ConfirmFormatModal", () => {
  it("closes on Escape and on the overlay, except while saving", async () => {
    const onClose = vi.fn();
    const { user, rerender } = render(
      <ConfirmFormatModal isOpen onConfirm={vi.fn()} onClose={onClose} />,
    );

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Fechar modal" }));
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(
      <ConfirmFormatModal
        isOpen
        isLoading
        onConfirm={vi.fn()}
        onClose={onClose}
      />,
    );
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Fechar modal" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("confirms with the destructive button", async () => {
    const onConfirm = vi.fn();
    const { user } = render(
      <ConfirmFormatModal isOpen onConfirm={onConfirm} onClose={vi.fn()} />,
    );

    expect(
      screen.getByRole("dialog", { name: "Confirmar alteração" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
