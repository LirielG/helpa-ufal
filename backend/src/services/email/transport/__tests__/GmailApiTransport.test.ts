import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GmailApiTransport from "@/services/email/transport/GmailApiTransport.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

const message = {
  to: "maria@helpa.test",
  subject: "Redefinição de senha",
  text: "Seu código é 123456",
  html: "<p>Seu código é <b>123456</b></p>",
};

const credentials = {
  clientId: "client-id",
  clientSecret: "client-secret",
  refreshToken: "refresh-token",
  from: "Helpa <helpa.ufal@gmail.com>",
};

function tokenResponse(accessToken = "access-1", expiresIn = 3600) {
  return new Response(
    JSON.stringify({ access_token: accessToken, expires_in: expiresIn }),
  );
}

describe("GmailApiTransport", () => {
  const fetchMock = vi.fn<typeof fetch>();
  let issuedTokens: number;

  beforeEach(() => {
    issuedTokens = 0;
    fetchMock.mockImplementation((input) => {
      if (String(input) === TOKEN_URL) {
        issuedTokens += 1;
        return Promise.resolve(tokenResponse(`access-${issuedTokens}`));
      }
      return Promise.resolve(new Response('{"id":"msg"}'));
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  function callsTo(url: string) {
    return fetchMock.mock.calls.filter(([input]) => String(input) === url);
  }

  function sentMime(index = 0): string {
    const init = callsTo(SEND_URL)[index]?.[1];
    const { raw } = JSON.parse(String(init?.body)) as { raw: string };
    return Buffer.from(raw, "base64url").toString("utf8");
  }

  it("exchanges the refresh token for an access token", async () => {
    await new GmailApiTransport(credentials).send(message);

    const [url, init] = callsTo(TOKEN_URL)[0] ?? [];
    expect(url).toBe(TOKEN_URL);
    expect(init?.method).toBe("POST");
    const params = new URLSearchParams(String(init?.body));
    expect(Object.fromEntries(params)).toEqual({
      grant_type: "refresh_token",
      client_id: "client-id",
      client_secret: "client-secret",
      refresh_token: "refresh-token",
    });
  });

  it("posts the MIME message as base64url with the bearer token", async () => {
    await new GmailApiTransport(credentials).send(message);

    const [url, init] = callsTo(SEND_URL)[0] ?? [];
    expect(url).toBe(SEND_URL);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ authorization: "Bearer access-1" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);

    const mime = sentMime();
    expect(mime).toContain("From: Helpa <helpa.ufal@gmail.com>");
    expect(mime).toContain("To: maria@helpa.test");
    expect(mime).toMatch(/^Subject: =\?UTF-8\?/m);
    expect(mime).toContain("text/plain");
    expect(mime).toContain("text/html");
  });

  it("encodes the subject and bodies so accents survive", async () => {
    await new GmailApiTransport(credentials).send(message);

    const mime = sentMime();
    expect(mime).toContain(
      "Subject: =?UTF-8?Q?Redefini=C3=A7=C3=A3o_de_senha?=",
    );
    expect(mime).toContain("Seu c=C3=B3digo =C3=A9 123456");
    expect(mime).not.toMatch(/[^\x00-\x7f]/);
  });

  it("falls back to the development sender without MAIL_FROM", async () => {
    const { from: _omitted, ...rest } = credentials;

    await new GmailApiTransport(rest).send(message);

    expect(sentMime()).toContain("From: Helpa <no-reply@helpa.local>");
  });

  it("reuses the access token across sends until it nears expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const transport = new GmailApiTransport(credentials);

    await transport.send(message);
    vi.advanceTimersByTime(3600_000 - 61_000);
    await transport.send(message);
    expect(callsTo(TOKEN_URL)).toHaveLength(1);

    vi.advanceTimersByTime(2_000);
    await transport.send(message);
    expect(callsTo(TOKEN_URL)).toHaveLength(2);
    expect(callsTo(SEND_URL)[2]?.[1]?.headers).toMatchObject({
      authorization: "Bearer access-2",
    });
  });

  it("makes a single token request for concurrent sends", async () => {
    const transport = new GmailApiTransport(credentials);

    await Promise.all([transport.send(message), transport.send(message)]);

    expect(callsTo(TOKEN_URL)).toHaveLength(1);
    expect(callsTo(SEND_URL)).toHaveLength(2);
  });

  it("rejects with the status and body when the token request fails, and retries on the next send", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('{"error":"invalid_grant"}', { status: 400 }),
    );
    const transport = new GmailApiTransport(credentials);

    await expect(transport.send(message)).rejects.toThrow(/400.*invalid_grant/);
    expect(callsTo(SEND_URL)).toHaveLength(0);

    await transport.send(message);
    expect(callsTo(SEND_URL)).toHaveLength(1);
  });

  it("rejects with the status and body when the send fails", async () => {
    const transport = new GmailApiTransport(credentials);
    await transport.send(message);
    fetchMock.mockResolvedValueOnce(
      new Response('{"error":{"message":"Daily limit"}}', { status: 429 }),
    );

    await expect(transport.send(message)).rejects.toThrow(/429.*Daily limit/);
    // A failure other than 401 keeps the cached token.
    await transport.send(message);
    expect(callsTo(TOKEN_URL)).toHaveLength(1);
  });

  it("drops the cached token after a 401 so the next send renews it", async () => {
    const transport = new GmailApiTransport(credentials);
    await transport.send(message);
    fetchMock.mockResolvedValueOnce(
      new Response('{"error":{"code":401}}', { status: 401 }),
    );

    await expect(transport.send(message)).rejects.toThrow(/401/);
    await transport.send(message);

    expect(callsTo(TOKEN_URL)).toHaveLength(2);
    expect(callsTo(SEND_URL).at(-1)?.[1]?.headers).toMatchObject({
      authorization: "Bearer access-2",
    });
  });

  it("does not touch the network when constructed", () => {
    new GmailApiTransport(credentials);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
