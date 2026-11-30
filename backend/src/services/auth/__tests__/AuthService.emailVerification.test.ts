import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import bcryptjs from "bcryptjs";
import type { User } from "@prisma/client";
import AuthService from "../AuthService.js";
import type { IUserRepository } from "@/repositories/auth/IUserRepository.js";
import type { IUserCodeRepository } from "@/repositories/auth/IUserCodeRepository.js";
import type { IEmailService } from "@/services/email/IEmailService.js";
import type { RegisterInput } from "@/schemas/auth/AuthSchemas.js";
import CustomError from "@/models/error/CustomError.js";
import ValidationError from "@/models/error/ValidationError.js";
import { hashUserCode } from "@/utils/userCode.js";

const PASSWORD = "Senha@123";
const PASSWORD_HASH = bcryptjs.hashSync(PASSWORD, 4);
const CODE = "ABCDEFGH";
const WRONG_CODE = "ZZZZZZZZ";
const INVALID_MESSAGE =
  "The verification code is invalid, expired or already used.";

const UNVERIFIED: User = {
  id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  fullName: "Maria  da Silva",
  email: "maria@ufal.br",
  passwordHash: PASSWORD_HASH,
  userType: "STUDENT",
  isManager: false,
  tokenVersion: 0,
  emailVerifiedAt: null,
  createdAt: new Date("2026-11-29T11:00:00.000Z"),
  updatedAt: new Date("2026-11-29T11:00:00.000Z"),
};

const VERIFIED: User = {
  ...UNVERIFIED,
  emailVerifiedAt: new Date("2026-11-29T11:05:00.000Z"),
};

const PENDING_CODE = {
  id: "0b6c2f4e-1d3a-4c5b-9e8f-7a6b5c4d3e2f",
  tokenHash: hashUserCode(CODE),
};

const REGISTER_INPUT: RegisterInput = {
  userType: "STUDENT",
  fullName: "Maria  da Silva",
  email: "maria@ufal.br",
  password: PASSWORD,
  course: "Ciência da Computação",
  registrationCode: "20260001",
};

function setup(user: User | null = UNVERIFIED) {
  const userRepository = {
    findByEmail: vi.fn().mockResolvedValue(user),
    createWithSubtype: vi.fn().mockResolvedValue(UNVERIFIED),
  };
  const userCodeRepository = {
    save: vi.fn().mockResolvedValue(undefined),
    findValid: vi.fn().mockResolvedValue(PENDING_CODE),
    reserveAttempt: vi.fn().mockResolvedValue(true),
    releaseAttempt: vi.fn().mockResolvedValue(undefined),
    lockIfExhausted: vi.fn().mockResolvedValue(undefined),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn().mockResolvedValue(VERIFIED),
  };
  const emailService = { send: vi.fn().mockResolvedValue(undefined) };
  const service = new AuthService({
    userRepository: userRepository as unknown as IUserRepository,
    userCodeRepository: userCodeRepository as unknown as IUserCodeRepository,
    emailService: emailService as unknown as IEmailService,
  });
  return { service, userRepository, userCodeRepository, emailService };
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the promise to reject.");
}

function expectInvalidVerificationCode(error: unknown) {
  expect(error).toBeInstanceOf(ValidationError);
  const validationError = error as ValidationError;
  expect(validationError.statusCode).toBe(422);
  expect(validationError.code).toBe("INVALID_VERIFICATION_CODE");
  expect(validationError.message).toBe(INVALID_MESSAGE);
  expect(validationError.errors).toEqual([
    {
      field: "code",
      code: "INVALID_VERIFICATION_CODE",
      message: INVALID_MESSAGE,
    },
  ]);
}

function expectEmailNotVerified(error: unknown) {
  expect(error).toBeInstanceOf(CustomError);
  const customError = error as CustomError;
  expect(customError.statusCode).toBe(403);
  expect(customError.code).toBe("EMAIL_NOT_VERIFIED");
}

beforeEach(() => {
  vi.useRealTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AuthService.register — e-mail verification", () => {
  it("saves only the HMAC of a fresh code, valid for 24 hours", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-29T12:00:00.000Z") });
    const { service, userCodeRepository, emailService } = setup(null);

    await service.register(REGISTER_INPUT);

    const saved = userCodeRepository.save.mock.calls[0][0];
    const { code } = emailService.send.mock.calls[0][2];
    const plain = code.replace("-", "");
    expect(saved).toEqual({
      userId: UNVERIFIED.id,
      type: "EMAIL_VERIFICATION",
      tokenHash: hashUserCode(plain),
      expiresAt: new Date("2026-11-30T12:00:00.000Z"),
    });
    expect(saved.tokenHash).not.toContain(plain);
  });

  it("e-mails the formatted code and the first name", async () => {
    const { service, emailService } = setup(null);

    await service.register(REGISTER_INPUT);

    expect(emailService.send).toHaveBeenCalledOnce();
    const [to, template, vars] = emailService.send.mock.calls[0];
    expect(to).toBe("maria@ufal.br");
    expect(template).toBe("emailVerificationCode");
    expect(vars).toEqual({
      firstName: "Maria",
      code: expect.stringMatching(
        /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/,
      ),
    });
  });

  it("still creates the account when the e-mail fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { service, emailService } = setup(null);
    emailService.send.mockRejectedValue(new Error("SMTP down"));

    const user = await service.register(REGISTER_INPUT);
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());

    expect(user.id).toBe(UNVERIFIED.id);
  });

  it("still creates the account when saving the code fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { service, userCodeRepository, emailService } = setup(null);
    userCodeRepository.save.mockRejectedValue(new Error("db down"));

    const user = await service.register(REGISTER_INPUT);

    expect(user.id).toBe(UNVERIFIED.id);
    expect(emailService.send).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalled();
  });
});

describe("AuthService.login — e-mail verification", () => {
  it("refuses an unverified account with the right password", async () => {
    const { service } = setup();

    const error = await captureError(
      service.login({ email: "maria@ufal.br", password: PASSWORD }),
    );

    expectEmailNotVerified(error);
  });

  it("keeps the pending code when it is still valid", async () => {
    const { service, userCodeRepository, emailService } = setup();

    await captureError(
      service.login({ email: "maria@ufal.br", password: PASSWORD }),
    );

    expect(userCodeRepository.findValid).toHaveBeenCalledWith(
      UNVERIFIED.id,
      "EMAIL_VERIFICATION",
      expect.any(Date),
    );
    expect(userCodeRepository.save).not.toHaveBeenCalled();
    expect(emailService.send).not.toHaveBeenCalled();
  });

  it("sends a new code when none is valid", async () => {
    const { service, userCodeRepository, emailService } = setup();
    userCodeRepository.findValid.mockResolvedValue(null);

    const error = await captureError(
      service.login({ email: "maria@ufal.br", password: PASSWORD }),
    );

    expectEmailNotVerified(error);
    expect(userCodeRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: UNVERIFIED.id,
        type: "EMAIL_VERIFICATION",
      }),
    );
    expect(emailService.send).toHaveBeenCalledWith(
      "maria@ufal.br",
      "emailVerificationCode",
      expect.anything(),
    );
  });

  it("still answers 403 when saving the new code fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { service, userCodeRepository } = setup();
    userCodeRepository.findValid.mockResolvedValue(null);
    userCodeRepository.save.mockRejectedValue(new Error("db down"));

    const error = await captureError(
      service.login({ email: "maria@ufal.br", password: PASSWORD }),
    );

    expectEmailNotVerified(error);
    expect(consoleError).toHaveBeenCalled();
  });

  it("answers 401, not 403, to a wrong password on an unverified account", async () => {
    const { service, userCodeRepository } = setup();

    const error = await captureError(
      service.login({ email: "maria@ufal.br", password: "Errada@123" }),
    );

    expect((error as CustomError).statusCode).toBe(401);
    expect(userCodeRepository.findValid).not.toHaveBeenCalled();
  });

  it("signs in a verified account", async () => {
    const { service } = setup(VERIFIED);

    const result = await service.login({
      email: "maria@ufal.br",
      password: PASSWORD,
    });

    expect(result.user.id).toBe(VERIFIED.id);
  });
});

describe("AuthService.verifyEmail", () => {
  it("consumes the code and confirms the account", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-29T12:00:00.000Z") });
    const { service, userCodeRepository } = setup();

    await service.verifyEmail({ email: "maria@ufal.br", code: CODE });

    expect(userCodeRepository.findValid).toHaveBeenCalledWith(
      UNVERIFIED.id,
      "EMAIL_VERIFICATION",
      new Date("2026-11-29T12:00:00.000Z"),
    );
    expect(userCodeRepository.verifyEmail).toHaveBeenCalledWith(
      PENDING_CODE.id,
      PENDING_CODE.tokenHash,
      new Date("2026-11-29T12:00:00.000Z"),
    );
  });

  it("answers the same 422 for an unknown e-mail", async () => {
    const { service } = setup(null);

    expectInvalidVerificationCode(
      await captureError(
        service.verifyEmail({ email: "ninguem@ufal.br", code: CODE }),
      ),
    );
  });

  it("answers the same 422 when there is no valid code", async () => {
    const { service, userCodeRepository } = setup();
    userCodeRepository.findValid.mockResolvedValue(null);

    expectInvalidVerificationCode(
      await captureError(
        service.verifyEmail({ email: "maria@ufal.br", code: CODE }),
      ),
    );
  });

  it("answers the same 422 to a wrong code and counts the attempt", async () => {
    const { service, userCodeRepository } = setup();

    expectInvalidVerificationCode(
      await captureError(
        service.verifyEmail({ email: "maria@ufal.br", code: WRONG_CODE }),
      ),
    );
    expect(userCodeRepository.reserveAttempt).toHaveBeenCalledWith(
      PENDING_CODE.id,
      PENDING_CODE.tokenHash,
      5,
      expect.any(Date),
    );
    expect(userCodeRepository.lockIfExhausted).toHaveBeenCalled();
    expect(userCodeRepository.verifyEmail).not.toHaveBeenCalled();
  });

  it("answers the same 422 when the attempts are exhausted", async () => {
    const { service, userCodeRepository } = setup();
    userCodeRepository.reserveAttempt.mockResolvedValue(false);

    expectInvalidVerificationCode(
      await captureError(
        service.verifyEmail({ email: "maria@ufal.br", code: CODE }),
      ),
    );
  });

  it("answers the same 422 when the code was used in the meantime", async () => {
    const { service, userCodeRepository } = setup();
    userCodeRepository.verifyEmail.mockResolvedValue(null);

    expectInvalidVerificationCode(
      await captureError(
        service.verifyEmail({ email: "maria@ufal.br", code: CODE }),
      ),
    );
  });
});

describe("AuthService.resendVerificationEmail", () => {
  it("replaces the pending code of an unverified account", async () => {
    const { service, userCodeRepository, emailService } = setup();

    await service.resendVerificationEmail({ email: "maria@ufal.br" });

    expect(userCodeRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: UNVERIFIED.id,
        type: "EMAIL_VERIFICATION",
      }),
    );
    expect(emailService.send).toHaveBeenCalledOnce();
  });

  it("does nothing for an e-mail without an account", async () => {
    const { service, userCodeRepository, emailService } = setup(null);

    await service.resendVerificationEmail({ email: "ninguem@ufal.br" });

    expect(userCodeRepository.save).not.toHaveBeenCalled();
    expect(emailService.send).not.toHaveBeenCalled();
  });

  it("does nothing for a verified account", async () => {
    const { service, userCodeRepository, emailService } = setup(VERIFIED);

    await service.resendVerificationEmail({ email: "maria@ufal.br" });

    expect(userCodeRepository.save).not.toHaveBeenCalled();
    expect(emailService.send).not.toHaveBeenCalled();
  });
});
