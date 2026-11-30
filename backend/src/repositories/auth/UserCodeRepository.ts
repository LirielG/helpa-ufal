import type { PrismaClient, User, UserCodeType } from "@prisma/client";
import { prisma } from "@/database/prisma.js";
import type {
  IUserCodeRepository,
  PendingUserCode,
  SaveUserCodeData,
} from "@/repositories/auth/IUserCodeRepository.js";

type Props = {
  prisma?: PrismaClient;
};

class UserCodeRepository implements IUserCodeRepository {
  private _prisma: PrismaClient;

  constructor(props?: Props) {
    this._prisma = props?.prisma ?? prisma;
  }

  public async save({
    userId,
    type,
    tokenHash,
    expiresAt,
  }: SaveUserCodeData): Promise<void> {
    // Prisma runs this as INSERT ... ON CONFLICT ("userId", "type"), so two
    // concurrent requests for the same user never raise a unique violation.
    await this._prisma.userCode.upsert({
      where: { userId_type: { userId, type } },
      create: { userId, type, tokenHash, expiresAt },
      update: {
        tokenHash,
        expiresAt,
        failedAttempts: 0,
        lockedUntil: null,
        createdAt: new Date(),
      },
    });
  }

  public async findValid(
    userId: string,
    type: UserCodeType,
    now: Date,
  ): Promise<PendingUserCode | null> {
    return this._prisma.userCode.findFirst({
      where: { userId, type, expiresAt: { gt: now } },
      select: { id: true, tokenHash: true },
    });
  }

  // The WHERE is re-checked under the row lock, so concurrent guesses cannot
  // take more than maxAttempts between them, and none gets in once
  // lockIfExhausted has set the lock. Filtering by tokenHash keeps a guess
  // against a replaced code from counting against the new one, since the
  // upsert in save keeps the row id.
  public async reserveAttempt(
    id: string,
    tokenHash: string,
    maxAttempts: number,
    now: Date,
  ): Promise<boolean> {
    const { count } = await this._prisma.userCode.updateMany({
      where: {
        id,
        tokenHash,
        failedAttempts: { lt: maxAttempts },
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
      data: { failedAttempts: { increment: 1 } },
    });
    return count > 0;
  }

  public async releaseAttempt(id: string, tokenHash: string): Promise<void> {
    await this._prisma.userCode.updateMany({
      where: { id, tokenHash, failedAttempts: { gt: 0 } },
      data: { failedAttempts: { decrement: 1 } },
    });
  }

  // Clearing the attempts here, while the lock still holds them off, means
  // reserveAttempt needs no special case for a lock that has ended.
  public async lockIfExhausted(
    id: string,
    tokenHash: string,
    maxAttempts: number,
    lockedUntil: Date,
  ): Promise<void> {
    await this._prisma.userCode.updateMany({
      where: { id, tokenHash, failedAttempts: { gte: maxAttempts } },
      data: { failedAttempts: 0, lockedUntil },
    });
  }

  public async resetPassword(
    id: string,
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<User | null> {
    const where = { id, tokenHash, expiresAt: { gt: now } };

    return this._prisma.$transaction(async (tx) => {
      const code = await tx.userCode.findFirst({
        where,
        select: { userId: true },
      });
      if (!code) return null;

      // Deleting is what makes the code single-use. Two concurrent requests
      // can both find the row, but the second delete waits on the first's
      // row lock and then matches nothing, so only one of them goes on.
      const { count } = await tx.userCode.deleteMany({ where });
      if (count === 0) return null;

      // The reset code reached the account through its inbox, so it proves
      // the e-mail too. An account already verified keeps its original date.
      await tx.user.updateMany({
        where: { id: code.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      await tx.userCode.deleteMany({
        where: { userId: code.userId, type: "EMAIL_VERIFICATION" },
      });

      // A new password revokes every token issued before it.
      return tx.user.update({
        where: { id: code.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
    });
  }

  public async verifyEmail(
    id: string,
    tokenHash: string,
    now: Date,
  ): Promise<User | null> {
    const where = { id, tokenHash, expiresAt: { gt: now } };

    return this._prisma.$transaction(async (tx) => {
      const code = await tx.userCode.findFirst({
        where,
        select: { userId: true },
      });
      if (!code) return null;

      // Same single-use guarantee as resetPassword: of two concurrent
      // requests, only the one whose delete matches the row goes on.
      const { count } = await tx.userCode.deleteMany({ where });
      if (count === 0) return null;

      return tx.user.update({
        where: { id: code.userId },
        data: { emailVerifiedAt: now },
      });
    });
  }
}

export default UserCodeRepository;
