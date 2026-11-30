import { afterEach, describe, expect, it, vi } from "vitest";
import EmailService from "@/services/email/EmailService.js";
import GmailApiTransport from "@/services/email/transport/GmailApiTransport.js";
import type { IEmailTransport } from "@/services/email/transport/IEmailTransport.js";
import NodemailerTransport from "@/services/email/transport/NodemailerTransport.js";

type EnvOverrides = Partial<
  Record<
    | "GMAIL_CLIENT_ID"
    | "GMAIL_CLIENT_SECRET"
    | "GMAIL_REFRESH_TOKEN"
    | "MAIL_FROM",
    string | undefined
  >
>;

const envOverrides = vi.hoisted((): EnvOverrides => ({}));

vi.mock("@/config/env.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/config/env.js")>();
  return {
    env: new Proxy(original.env, {
      get: (target, key: string) =>
        key in envOverrides
          ? envOverrides[key as keyof EnvOverrides]
          : target[key as keyof typeof target],
    }),
  };
});

vi.mock("@/services/email/transport/GmailApiTransport.js", () => ({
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
      for (const key of Object.keys(envOverrides)) {
        delete envOverrides[key as keyof EnvOverrides];
      }
      vi.clearAllMocks();
    });

    it("uses the Gmail API when the GMAIL_* variables are set", () => {
      Object.assign(envOverrides, {
        GMAIL_CLIENT_ID: "client-id",
        GMAIL_CLIENT_SECRET: "client-secret",
        GMAIL_REFRESH_TOKEN: "refresh-token",
        MAIL_FROM: "Helpa <helpa.ufal@gmail.com>",
      });

      new EmailService();

      expect(GmailApiTransport).toHaveBeenCalledWith({
        clientId: "client-id",
        clientSecret: "client-secret",
        refreshToken: "refresh-token",
        from: "Helpa <helpa.ufal@gmail.com>",
      });
      expect(NodemailerTransport).not.toHaveBeenCalled();
    });

    it("uses SMTP when the GMAIL_* variables are not set", () => {
      Object.assign(envOverrides, {
        GMAIL_CLIENT_ID: undefined,
        GMAIL_CLIENT_SECRET: undefined,
        GMAIL_REFRESH_TOKEN: undefined,
      });

      new EmailService();

      expect(NodemailerTransport).toHaveBeenCalledTimes(1);
      expect(GmailApiTransport).not.toHaveBeenCalled();
    });
  });
});
