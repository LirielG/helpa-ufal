-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- Accounts created before e-mail confirmation existed count as confirmed.
UPDATE "User" SET "emailVerifiedAt" = "createdAt";
