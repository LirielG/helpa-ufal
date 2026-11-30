import UserRepository from "@/repositories/auth/UserRepository.js";
import type { IUserRepository } from "@/repositories/auth/IUserRepository.js";
import UserCodeRepository from "@/repositories/auth/UserCodeRepository.js";
import type {
  IUserCodeRepository,
  PendingUserCode,
} from "@/repositories/auth/IUserCodeRepository.js";
import type { IAuthService } from "@/services/auth/IAuthService.js";
import EmailService from "@/services/email/EmailService.js";
import type { IEmailService } from "@/services/email/IEmailService.js";
import CustomError from "@/models/error/CustomError.js";
import ValidationError from "@/models/error/ValidationError.js";
import bcryptjs from "bcryptjs";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/config/env.js";
import { signJwt } from "@/utils/jwt.js";
import { BCRYPT_SALT_ROUNDS } from "@/utils/password.js";
import { firstName } from "@/utils/user.js";
import { hashUserCode, USER_CODE_LENGTH } from "@/utils/userCode.js";
import {
  formatValidationCode,
  generateValidationCode,
} from "@/utils/validationCode.js";
import type {
  ForgotPasswordInput,
  Login,
  RegisterInput,
  ResendVerificationEmailInput,
  ResetPasswordInput,
  VerifyEmailInput,
  VerifyResetCodeInput,
} from "@/schemas/auth/AuthSchemas.js";
import type { AuthenticatedUser, UserResponse } from "@/types/auth.js";
import type { User, UserCodeType } from "@prisma/client";

type Props = {
  userRepository?: IUserRepository;
  userCodeRepository?: IUserCodeRepository;
  emailService?: IEmailService;
};

const RESET_CODE_TTL_MS = 30 * 60_000;
// Longer than the reset code: the e-mail may be opened well after sign-up.
const VERIFICATION_CODE_TTL_MS = 24 * 60 * 60_000;
// With 40 bits, five guesses per window leave an attacker no real chance even
// across many IPs, and still forgive a few typos.
const MAX_FAILED_CODE_ATTEMPTS = 5;
// Locking instead of deleting keeps someone who only knows the e-mail from
// destroying the owner's code: the owner waits, then uses the same code. The
// windows that fit in each TTL cap the guesses at about 10 per reset code
// and 480 per verification code, still far from 2^40.
const CODE_LOCK_MS = 15 * 60_000;

type InvalidCodeErrorCode = "INVALID_RESET_CODE" | "INVALID_VERIFICATION_CODE";

// The same answer for an unknown e-mail and for a missing, expired, wrong or
// exhausted code, so the response body never tells which of them it was, nor
// whether the e-mail has an account.
function invalidCodeError(
  code: InvalidCodeErrorCode,
  message: string,
): () => ValidationError {
  return () =>
    new ValidationError([{ field: "code", code, message }], message, {
      status: 422,
      code,
    });
}

const invalidResetCode = invalidCodeError(
  "INVALID_RESET_CODE",
  "The reset code is invalid, expired or already used.",
);
const invalidVerificationCode = invalidCodeError(
  "INVALID_VERIFICATION_CODE",
  "The verification code is invalid, expired or already used.",
);

class AuthService implements IAuthService {
  private _userRepository: IUserRepository;
  private _userCodeRepository: IUserCodeRepository;
  private _emailService: IEmailService;

  constructor(props?: Props) {
    this._userRepository = props?.userRepository ?? new UserRepository();
    this._userCodeRepository =
      props?.userCodeRepository ?? new UserCodeRepository();
    this._emailService = props?.emailService ?? new EmailService();
  }

  public async login(
    data: Login,
  ): Promise<{ token: string; user: UserResponse }> {
    const user = await this._userRepository.findByEmail(data.email);

    if (!user) {
      throw new CustomError(401, "Invalid credentials.");
    }

    const passwordMatch = await bcryptjs.compare(
      data.password,
      user.passwordHash,
    );

    if (!passwordMatch) {
      throw new CustomError(401, "Invalid credentials.");
    }

    // Checked only after the password, so the 403 does not reveal which
    // e-mails have an account.
    if (!user.emailVerifiedAt) {
      const pending = await this._userCodeRepository.findValid(
        user.id,
        "EMAIL_VERIFICATION",
        new Date(),
      );
      // The 403 is what sends the visitor to the code screen, where the
      // resend covers a code that failed to go out; a 500 would leave them
      // stuck on the login instead.
      if (!pending) {
        await this._issueVerificationCode(user).catch((error) =>
          console.error("[AuthService] Verification code issue failed:", error),
        );
      }

      throw new CustomError(403, "Email address not verified.", {
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    const authenticatedUser: AuthenticatedUser = {
      id: user.id,
      userType: user.userType,
      isManager: user.isManager,
      tokenVersion: user.tokenVersion,
    };

    const loginUser: UserResponse = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      userType: user.userType,
      isManager: user.isManager,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    const token = signJwt(authenticatedUser);

    return { token, user: loginUser };
  }

  public async register(data: RegisterInput): Promise<UserResponse> {
    const existingUser = await this._userRepository.findByEmail(data.email);

    if (existingUser) {
      throw new CustomError(409, "Email already in use.", {
        code: "ALREADY_IN_USE",
        details: { field: "email" },
      });
    }

    const passwordHash = await bcryptjs.hash(data.password, BCRYPT_SALT_ROUNDS);

    const newUser = await this._userRepository.createWithSubtype({
      ...data,
      passwordHash,
    });

    // The account already exists, so a failure here must not turn into a 500:
    // retrying the sign-up would then hit 409. The resend route covers it.
    await this._issueVerificationCode(newUser).catch((error) =>
      console.error("[AuthService] Verification code issue failed:", error),
    );

    const userResponse: UserResponse = {
      id: newUser.id,
      fullName: newUser.fullName,
      email: newUser.email,
      userType: newUser.userType,
      isManager: newUser.isManager,
      createdAt: newUser.createdAt,
      updatedAt: newUser.updatedAt,
    };

    return userResponse;
  }

  // Resolves the same way whether or not the e-mail has an account, and never
  // waits for the SMTP server, so neither the answer nor its timing depends
  // on the delivery.
  public async requestPasswordReset({
    email,
  }: ForgotPasswordInput): Promise<void> {
    const user = await this._userRepository.findByEmail(email);
    if (!user) return;

    const code = generateValidationCode(USER_CODE_LENGTH);
    await this._userCodeRepository.save({
      userId: user.id,
      type: "PASSWORD_RESET",
      tokenHash: hashUserCode(code),
      expiresAt: new Date(Date.now() + RESET_CODE_TTL_MS),
    });

    void this._emailService
      .send(user.email, "passwordResetCode", {
        firstName: firstName(user.fullName),
        code: formatValidationCode(code),
        // In the fragment, the e-mail and the code are never sent to a server
        // nor leaked in the Referer header.
        resetUrl: `${env.APP_PUBLIC_URL}/reset-password#email=${encodeURIComponent(user.email)}&code=${code}`,
      })
      .catch((error) =>
        console.error("[AuthService] Password reset email failed:", error),
      );
  }

  // Sessions are not created here: after verifying, the user signs in.
  public async verifyEmail({ email, code }: VerifyEmailInput): Promise<void> {
    const pending = await this._checkCode(
      email,
      code,
      "EMAIL_VERIFICATION",
      invalidVerificationCode,
    );

    const user = await this._userCodeRepository.verifyEmail(
      pending.id,
      pending.tokenHash,
      new Date(),
    );
    if (!user) throw invalidVerificationCode();
  }

  // Resolves the same way for an unknown, verified or unverified e-mail, and
  // never waits for the SMTP server, like requestPasswordReset.
  public async resendVerificationEmail({
    email,
  }: ResendVerificationEmailInput): Promise<void> {
    const user = await this._userRepository.findByEmail(email);
    if (!user || user.emailVerifiedAt) return;

    await this._issueVerificationCode(user);
  }

  // Checks without consuming: the code is only used up by resetPassword.
  public async verifyResetCode({
    email,
    code,
  }: VerifyResetCodeInput): Promise<void> {
    await this._checkCode(email, code, "PASSWORD_RESET", invalidResetCode);
  }

  // Sessions are not created here: after the reset the user signs in again.
  public async resetPassword({
    email,
    code,
    newPassword,
  }: ResetPasswordInput): Promise<void> {
    // Checked before bcrypt, so a guessed code does not cost the server a
    // hash. The check does not replace the one in the transaction below,
    // which is what stops two requests from using the same code.
    const pending = await this._checkCode(
      email,
      code,
      "PASSWORD_RESET",
      invalidResetCode,
    );

    // Hashed before the transaction, so bcrypt does not hold it open.
    const passwordHash = await bcryptjs.hash(newPassword, BCRYPT_SALT_ROUNDS);

    const user = await this._userCodeRepository.resetPassword(
      pending.id,
      pending.tokenHash,
      passwordHash,
      new Date(),
    );
    if (!user) throw invalidResetCode();

    void this._emailService
      .send(user.email, "passwordChanged", {
        firstName: firstName(user.fullName),
      })
      .catch((error) =>
        console.error("[AuthService] Password changed email failed:", error),
      );
  }

  // Saving replaces any pending code, so the previous one stops working.
  // The e-mail is not awaited: callers answer before the SMTP server does.
  private async _issueVerificationCode(user: User): Promise<void> {
    const code = generateValidationCode(USER_CODE_LENGTH);
    await this._userCodeRepository.save({
      userId: user.id,
      type: "EMAIL_VERIFICATION",
      tokenHash: hashUserCode(code),
      expiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MS),
    });

    void this._emailService
      .send(user.email, "emailVerificationCode", {
        firstName: firstName(user.fullName),
        code: formatValidationCode(code),
      })
      .catch((error) =>
        console.error("[AuthService] Verification email failed:", error),
      );
  }

  // The code is matched only against the pending code of that type of the
  // account with that e-mail, so a guess tests a single account. The attempt
  // is taken before comparing, so guesses in flight already count and
  // concurrent requests cannot test more than MAX_FAILED_CODE_ATTEMPTS codes
  // per lock window; a right guess gives its attempt back. While the code is
  // locked, even the right code gets the same error, so the answer never
  // tells whether the e-mail has an account.
  private async _checkCode(
    email: string,
    code: string,
    type: UserCodeType,
    invalidCode: () => ValidationError,
  ): Promise<PendingUserCode> {
    const user = await this._userRepository.findByEmail(email);
    if (!user) throw invalidCode();

    const pending = await this._userCodeRepository.findValid(
      user.id,
      type,
      new Date(),
    );
    if (!pending) throw invalidCode();

    const reserved = await this._userCodeRepository.reserveAttempt(
      pending.id,
      pending.tokenHash,
      MAX_FAILED_CODE_ATTEMPTS,
      new Date(),
    );
    if (!reserved) throw invalidCode();

    const isMatch = timingSafeEqual(
      Buffer.from(pending.tokenHash, "hex"),
      Buffer.from(hashUserCode(code), "hex"),
    );
    if (!isMatch) {
      await this._userCodeRepository.lockIfExhausted(
        pending.id,
        pending.tokenHash,
        MAX_FAILED_CODE_ATTEMPTS,
        new Date(Date.now() + CODE_LOCK_MS),
      );
      throw invalidCode();
    }

    await this._userCodeRepository.releaseAttempt(
      pending.id,
      pending.tokenHash,
    );
    return pending;
  }
}
export default AuthService;
