import { useId, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@/test";
import { Modal } from "../Modal";

function TestModal({
  title,
  onClose,
  closeDisabled,
  size,
  children,
}: {
  title: string;
  onClose: () => void;
  closeDisabled?: boolean;
  size?: "md" | "wide";
  children?: React.ReactNode;
}) {
  const titleId = useId();

  return (
    <Modal
      onClose={onClose}
      closeDisabled={closeDisabled}
      size={size}
      labelledBy={titleId}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </Modal>
  );
}

function NestedModals() {
  const [outerOpen, setOuterOpen] = useState(true);
  const [innerOpen, setInnerOpen] = useState(true);

  return (
    <>
      {outerOpen && (
        <TestModal title="Externo" onClose={() => setOuterOpen(false)} />
      )}
      {innerOpen && (
        <TestModal title="Interno" onClose={() => setInnerOpen(false)} />
      )}
    </>
  );
}

describe("Modal", () => {
  it("exposes a modal dialog named by its title", () => {
    render(<TestModal title="Confirmar" onClose={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "Confirmar" })).toHaveAttribute(
      "aria-modal",
      "true",
    );
  });

  it("closes on Escape and on a click on the overlay", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<TestModal title="Confirmar" onClose={onClose} />);

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Fechar modal" }));

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("ignores Escape and the overlay while closing is disabled", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<TestModal title="Confirmar" onClose={onClose} closeDisabled />);

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Fechar modal" }));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes only the topmost of two open modals on Escape", async () => {
    const user = userEvent.setup();
    render(<NestedModals />);

    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "Interno" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Externo" })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "Externo" }),
    ).not.toBeInTheDocument();
  });

  it("unlocks page scrolling when nested modals close together", async () => {
    function BothClose() {
      const [open, setOpen] = useState(true);
      if (!open) return null;
      return (
        <>
          <TestModal title="Externo" onClose={vi.fn()} />
          <TestModal title="Interno" onClose={() => setOpen(false)} />
        </>
      );
    }
    const user = userEvent.setup();
    render(<BothClose />);
    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
  });

  it("uses the medium width by default and the wide one on request", () => {
    const { unmount } = render(<TestModal title="Médio" onClose={vi.fn()} />);
    expect(screen.getByRole("dialog")).toHaveClass("max-w-md");
    unmount();

    render(<TestModal title="Largo" onClose={vi.fn()} size="wide" />);
    expect(screen.getByRole("dialog")).toHaveClass("max-w-2xl");
  });

  it("has an overlay without blur", () => {
    render(<TestModal title="Confirmar" onClose={vi.fn()} />);

    const overlay = screen.getByRole("button", { name: "Fechar modal" });
    expect(overlay).toHaveClass("bg-black/50");
    expect(overlay.className).not.toMatch(/backdrop-blur/);
  });
});
