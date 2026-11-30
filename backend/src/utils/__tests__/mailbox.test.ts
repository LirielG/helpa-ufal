import { describe, expect, it } from "vitest";
import { parseMailbox } from "@/utils/mailbox.js";

describe("parseMailbox", () => {
  it("splits a named mailbox into name and e-mail", () => {
    expect(parseMailbox("Helpa <no-reply@helpa.ufal.br>")).toEqual({
      name: "Helpa",
      email: "no-reply@helpa.ufal.br",
    });
  });

  it("drops the quotes around a quoted name", () => {
    expect(parseMailbox('"Helpa UFAL" <no-reply@helpa.ufal.br>')).toEqual({
      name: "Helpa UFAL",
      email: "no-reply@helpa.ufal.br",
    });
  });

  it("returns only the e-mail for a bare address", () => {
    expect(parseMailbox(" no-reply@helpa.ufal.br ")).toEqual({
      email: "no-reply@helpa.ufal.br",
    });
  });

  it("returns only the e-mail when the angle brackets have no name", () => {
    expect(parseMailbox("<no-reply@helpa.ufal.br>")).toEqual({
      email: "no-reply@helpa.ufal.br",
    });
  });

  it.each(["Helpa", "Helpa <not-an-email>", "Helpa <a@b.com", ""])(
    "rejects %j",
    (value) => {
      expect(parseMailbox(value)).toBeNull();
    },
  );
});
