import { describe, expect, it } from "vitest";
import emailVerificationCode from "@/services/email/templates/emailVerificationCode.js";

describe("emailVerificationCode template", () => {
  const email = emailVerificationCode.render({
    firstName: "Maria",
    code: "ABCD-EFGH",
  });

  it("uses the agreed subject", () => {
    expect(email.subject).toBe("Confirme seu e-mail no Helpa");
  });

  it("renders the code and the 24-hour validity in the plain-text body", () => {
    expect(email.text).toBe(
      "Olá, Maria! Para começar a usar sua conta no Helpa, confirme seu " +
        "e-mail com o código abaixo. Ele vale por 24 horas.\n\n" +
        "Código: ABCD-EFGH\n\n" +
        "Se você não criou uma conta no Helpa, ignore este e-mail.",
    );
  });

  it("renders the HTML with the heading and the code box", () => {
    expect(email.html).toContain("Confirme seu e-mail");
    expect(email.html).toContain("Olá, Maria!");
    expect(email.html).toContain(">ABCD-EFGH</p>");
    expect(email.html).toContain("24 horas");
  });

  it("escapes the name in the HTML and keeps it literal in the text", () => {
    const hostile = emailVerificationCode.render({
      firstName: "<b>Eve</b>",
      code: "ABCD-EFGH",
    });

    expect(hostile.html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
    expect(hostile.html).not.toContain("<b>Eve</b>");
    expect(hostile.text).toContain("Olá, <b>Eve</b>!");
  });
});
