import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BrevoApiTransport from "@/services/email/transport/BrevoApiTransport.js";

const message = {
  to: "maria@helpa.test",
  subject: "Assunto",
  text: "Texto",
  html: "<p>Texto</p>",
};

describe("BrevoApiTransport", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockResolvedValue(new Response('{"messageId":"id"}'));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  function lastRequest() {
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    return {
      url,
      init,
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    };
  }

  it("posts the message to the Brevo send endpoint with the API key", async () => {
    await new BrevoApiTransport({
      apiKey: "xkeysib-test",
      from: "Helpa <no-reply@helpa.ufal.br>",
    }).send(message);

    const { url, init, body } = lastRequest();
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      "api-key": "xkeysib-test",
      "content-type": "application/json",
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(body).toEqual({
      sender: { name: "Helpa", email: "no-reply@helpa.ufal.br" },
      to: [{ email: "maria@helpa.test" }],
      subject: "Assunto",
      htmlContent: "<p>Texto</p>",
      textContent: "Texto",
    });
  });

  it("sends a bare MAIL_FROM address without a sender name", async () => {
    await new BrevoApiTransport({
      apiKey: "xkeysib-test",
      from: "no-reply@helpa.ufal.br",
    }).send(message);

    expect(lastRequest().body.sender).toEqual({
      email: "no-reply@helpa.ufal.br",
    });
  });

  it("falls back to the development sender without MAIL_FROM", async () => {
    await new BrevoApiTransport({ apiKey: "xkeysib-test" }).send(message);

    expect(lastRequest().body.sender).toEqual({
      name: "Helpa",
      email: "no-reply@helpa.local",
    });
  });

  it("rejects with the status and the response body on a non-2xx answer", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"code":"unauthorized","message":"Key not found"}', {
        status: 401,
      }),
    );
    const transport = new BrevoApiTransport({
      apiKey: "xkeysib-wrong",
      from: "Helpa <no-reply@helpa.ufal.br>",
    });

    await expect(transport.send(message)).rejects.toThrow(/401.*Key not found/);
  });

  it("propagates network failures", async () => {
    const failure = new TypeError("fetch failed");
    fetchMock.mockRejectedValue(failure);
    const transport = new BrevoApiTransport({ apiKey: "xkeysib-test" });

    await expect(transport.send(message)).rejects.toBe(failure);
  });

  it("refuses a MAIL_FROM it cannot split into name and e-mail", () => {
    expect(
      () => new BrevoApiTransport({ apiKey: "xkeysib-test", from: "Helpa" }),
    ).toThrow(/MAIL_FROM/);
  });

  it("does not touch the network when constructed", () => {
    new BrevoApiTransport({ apiKey: "xkeysib-test" });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
