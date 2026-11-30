import type { User, UserCodeType } from "@prisma/client";

export type SaveUserCodeData = {
  userId: string;
  type: UserCodeType;
  tokenHash: string;
  expiresAt: Date;
};

export type PendingUserCode = {
  id: string;
  tokenHash: string;
};

export interface IUserCodeRepository {
  // Replaces the user's pending code of that type, if any, and clears its
  // failed attempts and lock.
  save(data: SaveUserCodeData): Promise<void>;
  // The user's unexpired code of that type, or null.
  findValid(
    userId: string,
    type: UserCodeType,
    now: Date,
  ): Promise<PendingUserCode | null>;
  // Takes one of the code's attempts, atomically. Returns false when the code
  // is locked at now, all maxAttempts are taken, or the code was replaced in
  // the meantime.
  reserveAttempt(
    id: string,
    tokenHash: string,
    maxAttempts: number,
    now: Date,
  ): Promise<boolean>;
  // Gives back an attempt taken by a right guess.
  releaseAttempt(id: string, tokenHash: string): Promise<void>;
  // Once all maxAttempts are taken, locks the code until lockedUntil and
  // clears its attempts for the window that follows.
  lockIfExhausted(
    id: string,
    tokenHash: string,
    maxAttempts: number,
    lockedUntil: Date,
  ): Promise<void>;
  // Consumes a valid password reset code, sets the new password and confirms
  // the e-mail if not yet verified, in one transaction. Returns null when the
  // code is expired, used or replaced.
  resetPassword(
    id: string,
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<User | null>;
  // Consumes a valid e-mail verification code and marks the e-mail as
  // verified in one transaction. Returns null when the code is expired, used
  // or replaced.
  verifyEmail(id: string, tokenHash: string, now: Date): Promise<User | null>;
}
