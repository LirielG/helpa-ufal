import { randomUUID } from "node:crypto";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import request from "supertest";
import { app } from "@/app.js";
import { prisma } from "@/database/prisma.js";
import EmailService from "@/services/email/EmailService.js";
import { hashUserCode } from "@/utils/userCode.js";
import { createStudent, DEFAULT_PASSWORD } from "../../helpers/factories.js";

const registerUrl = "/auth/register";
const loginUrl = "/auth/login";
const verifyUrl = "/auth/verify-email";
const resendUrl = "/auth/verify-email/resend";
const PASSWORD = "Senha@123";

const INVALID_CODE_BODY = {
  status: 422,
  code: "INVALID_VERIFICATION_CODE",
  message: "The verification code is invalid, expired or already used.",
  errors: [
    {
      field: "code",
      code: "INVALID_VERIFICATION_CODE",
      message: "The verification code is invalid, expired or already used.",
    },
  ],
};

let send: MockInstance<EmailService["send"]>;

beforeEach(() => {
  send = vi.spyOn(EmailService.prototype, "send");
});

afterEach(() => {
  vi.restoreAllMocks();
});

// The codes e-mailed to that address, as stored: the e-mail shows XXXX-XXXX.
function sentCodes(email: string): string[] {
  return send.mock.calls
    .filter(
      ([to, template]) => to === email && template === "emailVerificationCode",
    )
    .map(([, , vars]) => (vars as { code: string }).code.replace("-", ""));
}

function lastSentCode(email: string): string {
  const codes = sentCodes(email);
  return codes[codes.length - 1];
}

async function register(): Promise<string> {
  const unique = randomUUID().slice(0, 8);
  const email = `verify-${unique}@ufal.br`;
  await request(app)
    .post(registerUrl)
    .send({
      userType: "STUDENT",
      fullName: "Ana Souza",
      email,
      password: PASSWORD,
      course: "Ciência da Computação",
      registrationCode: `verify-${unique}`,
    })
    .expect(201);
  return email;
}

function login(email: string, password = PASSWORD) {
  return request(app).post(loginUrl).send({ email, password });
}

function verify(email: string, code: string) {
  return request(app).post(verifyUrl).send({ email, code });
}

describe("POST /auth/register — e-mail verification", () => {
  it("creates the account unverified and e-mails a code valid for 24 hours", async () => {
    const before = Date.now();
    const email = await register();

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(send).toHaveBeenCalledWith(email, "emailVerificationCode", {
      firstName: "Ana",
      code: expect.stringMatching(
        /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/,
      ),
    });
    const stored = await prisma.userCode.findUniqueOrThrow({
      where: { userId_type: { userId: user.id, type: "EMAIL_VERIFICATION" } },
    });
    expect(stored.tokenHash).toBe(hashUserCode(lastSentCode(email)));
    const ttl = stored.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThan(24 * 60 * 60_000 - 60_000);
    expect(ttl).toBeLessThanOrEqual(24 * 60 * 60_000 + 60_000);
  });

  it("still answers 201 when the e-mail cannot be sent", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    send.mockRejectedValue(new Error("SMTP down"));

    const email = await register();

    expect(await prisma.user.count({ where: { email } })).toBe(1);
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());
  });
});

describe("POST /auth/login — e-mail verification", () => {
  it("answers 403 EMAIL_NOT_VERIFIED without a cookie after a new sign-up", async () => {
    const email = await register();

    const response = await login(email);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("EMAIL_NOT_VERIFIED");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("keeps the pending code while it is valid", async () => {
    const email = await register();
    const code = lastSentCode(email);

    await login(email).expect(403);

    expect(sentCodes(email)).toEqual([code]);
  });

  it("sends a new code when the pending one has expired", async () => {
    const email = await register();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    await prisma.userCode.update({
      where: { userId_type: { userId: user.id, type: "EMAIL_VERIFICATION" } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await login(email).expect(403);

    expect(sentCodes(email)).toHaveLength(2);
    await verify(email, lastSentCode(email)).expect(204);
  });

  it("answers 401, not 403, to a wrong password on an unverified account", async () => {
    const email = await register();

    const response = await login(email, "Errada@123");

    expect(response.status).toBe(401);
  });

  it("lets accounts created before the migration in without confirming", async () => {
    const { user } = await createStudent({
      emailVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    await login(user.email, DEFAULT_PASSWORD).expect(200);
  });
});

describe("POST /auth/verify-email", () => {
  it("confirms the account with the e-mailed code, and the next login works", async () => {
    const email = await register();

    const response = await verify(email, lastSentCode(email));

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(response.headers["set-cookie"]).toBeUndefined();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).not.toBeNull();
    const loggedIn = await login(email).expect(200);
    expect(loggedIn.headers["set-cookie"]).toBeDefined();
  });

  it("accepts the code as typed: lowercase and with the hyphen", async () => {
    const email = await register();
    const code = lastSentCode(email);

    await verify(
      email,
      `${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase(),
    ).expect(204);
  });

  it("answers 422 when the same code is used again", async () => {
    const email = await register();
    const code = lastSentCode(email);
    await verify(email, code).expect(204);

    const response = await verify(email, code);

    expect(response.status).toBe(422);
    expect(response.body).toEqual(INVALID_CODE_BODY);
  });

  it("answers the same 422 to an expired code", async () => {
    const email = await register();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    await prisma.userCode.update({
      where: { userId_type: { userId: user.id, type: "EMAIL_VERIFICATION" } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await verify(email, lastSentCode(email));

    expect(response.status).toBe(422);
    expect(response.body).toEqual(INVALID_CODE_BODY);
  });

  it("answers the same 422 to an e-mail without an account", async () => {
    const response = await verify("nobody@ufal.br", "ABCDEFGH");

    expect(response.status).toBe(422);
    expect(response.body).toEqual(INVALID_CODE_BODY);
  });

  it("does not accept another account's code", async () => {
    const first = await register();
    const second = await register();

    const response = await verify(second, lastSentCode(first));

    expect(response.status).toBe(422);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: second },
    });
    expect(user.emailVerifiedAt).toBeNull();
  });

  it("locks the code after five wrong attempts and accepts it once the lock is over", async () => {
    const email = await register();
    const code = lastSentCode(email);
    const wrong = code === "ZZZZZZZZ" ? "YYYYYYYY" : "ZZZZZZZZ";

    for (let attempt = 0; attempt < 5; attempt++) {
      await verify(email, wrong).expect(422);
    }

    const locked = await verify(email, code);
    expect(locked.status).toBe(422);
    expect(locked.body).toEqual(INVALID_CODE_BODY);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const stored = await prisma.userCode.findUniqueOrThrow({
      where: { userId_type: { userId: user.id, type: "EMAIL_VERIFICATION" } },
    });
    expect(stored.lockedUntil?.getTime()).toBeGreaterThan(Date.now());

    await prisma.userCode.update({
      where: { id: stored.id },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });
    await verify(email, code).expect(204);
  });

  it("does not accept a password reset code", async () => {
    const { user } = await createStudent({ emailVerifiedAt: null });
    await request(app)
      .post("/auth/forgot-password")
      .send({ email: user.email })
      .expect(204);
    const resetCall = send.mock.calls.find(
      ([to, template]) => to === user.email && template === "passwordResetCode",
    );
    const resetCode = (resetCall?.[2] as { code: string }).code;

    const response = await verify(user.email, resetCode);

    expect(response.status).toBe(422);
  });

  it("answers 400 to a malformed code or e-mail", async () => {
    const badCode = await request(app)
      .post(verifyUrl)
      .send({ email: "maria@ufal.br", code: "ABC" });
    const badEmail = await request(app)
      .post(verifyUrl)
      .send({ email: "maria", code: "ABCDEFGH" });

    expect(badCode.status).toBe(400);
    expect(badCode.body.errors[0].field).toBe("code");
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.errors[0].field).toBe("email");
  });
});

describe("POST /auth/verify-email/resend", () => {
  it("replaces the pending code: the previous one stops working", async () => {
    const email = await register();
    const previous = lastSentCode(email);

    const response = await request(app).post(resendUrl).send({ email });

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    const current = lastSentCode(email);
    expect(sentCodes(email)).toHaveLength(2);
    await verify(email, previous).expect(422);
    await verify(email, current).expect(204);
  });

  it("answers 204 to an e-mail without an account, sending nothing", async () => {
    const response = await request(app)
      .post(resendUrl)
      .send({ email: "nobody@ufal.br" });

    expect(response.status).toBe(204);
    expect(send).not.toHaveBeenCalled();
  });

  it("answers 204 to a verified account, sending nothing", async () => {
    const { user } = await createStudent();

    const response = await request(app)
      .post(resendUrl)
      .send({ email: user.email });

    expect(response.status).toBe(204);
    expect(send).not.toHaveBeenCalled();
    expect(await prisma.userCode.count({ where: { userId: user.id } })).toBe(0);
  });

  it("answers 400 to a malformed e-mail", async () => {
    const response = await request(app)
      .post(resendUrl)
      .send({ email: "maria" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });
});
