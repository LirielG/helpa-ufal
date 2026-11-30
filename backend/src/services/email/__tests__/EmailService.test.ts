import { afterEach, describe, expect, it, vi } from "vitest";
import EmailService from "@/services/email/EmailService.js";
import BrevoApiTransport from "@/services/email/transport/BrevoApiTransport.js";
import type { IEmailTransport } from "@/services/email/transport/IEmailTransport.js";
import NodemailerTransport from "@/services/email/transport/NodemailerTransport.js";

const envOverrides = vi.hoisted(
  (): { BREVO_API_KEY?: string; MAIL_FROM?: string } => ({}),
);

vi.mock("@/config/env.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/config/env.js")>();
  return {
    env: new Proxy(original.env, {
      get: (target, key: string) =>
        key in envOverrides
          ? envOverrides[key as keyof typeof envOverrides]
          : target[key as keyof typeof target],
    }),
  };
});

vi.mock("@/services/email/transport/BrevoApiTransport.js", () => ({
  default: vi.fn(),
}));
vi.mock("@/services/email/transport/NodemailerTransport.js", () => ({
  default: vi.fn(),
}));

function fakeTransport(
  send: IEmailTransport["send"] = vi.fn().mockResolvedValue(undefined),
): IEmailTransport {
  return { send };
}

describe("EmailService", () => {
  it("hands the rendered template to the transport", async () => {
    const transport = fakeTransport();
    const service = new EmailService({ transport });

    await service.send("maria@helpa.test", "passwordChanged", {
      firstName: "Maria",
    });

    expect(transport.send).toHaveBeenCalledTimes(1);
    const message = vi.mocked(transport.send).mock.calls[0]?.[0];
    expect(message?.to).toBe("maria@helpa.test");
    expect(message?.subject).toBe("Sua senha do Helpa foi alterada");
    expect(message?.text).toContain("Olá, Maria!");
    expect(message?.html).toContain("Senha alterada");
  });

  it("escapes the variables in the HTML but not in the text", async () => {
    const transport = fakeTransport();
    const service = new EmailService({ transport });

    await service.send("eve@helpa.test", "passwordChanged", {
      firstName: "<b>Eve</b>",
    });

    const message = vi.mocked(transport.send).mock.calls[0]?.[0];
    expect(message?.html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
    expect(message?.html).not.toContain("<b>Eve</b>");
    expect(message?.text).toContain("<b>Eve</b>");
  });

  it("rejects when the transport fails", async () => {
    const failure = new Error("SMTP down");
    const service = new EmailService({
      transport: fakeTransport(vi.fn().mockRejectedValue(failure)),
    });

    await expect(
      service.send("maria@helpa.test", "passwordChanged", {
        firstName: "Maria",
      }),
    ).rejects.toBe(failure);
  });

  describe("default transport", () => {
    afterEach(() => {
      delete envOverrides.BREVO_API_KEY;
      delete envOverrides.MAIL_FROM;
      vi.clearAllMocks();
    });

    it("uses the Brevo API when BREVO_API_KEY is set", () => {
      envOverrides.BREVO_API_KEY = "xkeysib-test";
      envOverrides.MAIL_FROM = "Helpa <no-reply@helpa.ufal.br>";

      new EmailService();

      expect(BrevoApiTransport).toHaveBeenCalledWith({
        apiKey: "xkeysib-test",
        from: "Helpa <no-reply@helpa.ufal.br>",
      });
      expect(NodemailerTransport).not.toHaveBeenCalled();
    });

    it("uses SMTP when BREVO_API_KEY is not set", () => {
      envOverrides.BREVO_API_KEY = undefined;

      new EmailService();

      expect(NodemailerTransport).toHaveBeenCalledTimes(1);
      expect(BrevoApiTransport).not.toHaveBeenCalled();
    });
  });
});
