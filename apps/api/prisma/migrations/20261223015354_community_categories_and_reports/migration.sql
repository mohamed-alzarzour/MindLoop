-- CreateEnum
CREATE TYPE "CategoryVerificationStatus" AS ENUM ('DRAFT', 'PENDING_VERIFICATION', 'COMMUNITY_UNVERIFIED', 'VERIFIED', 'REJECTED', 'SUSPENDED');

-- AlterEnum
ALTER TYPE "CreditTxType" ADD VALUE 'COMMUNITY_REWARD';

-- AlterEnum
ALTER TYPE "QuestionSource" ADD VALUE 'COMMUNITY';

-- AlterTable
ALTER TABLE "question_reports" ADD COLUMN     "refundIssued" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "refundedCredits" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "suggestedAnswer" TEXT;

-- AlterTable
ALTER TABLE "sub_categories" ADD COLUMN     "creatorUserId" TEXT,
ADD COLUMN     "errorReportCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "isCommunity" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "playCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rewardCredits" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "rewardGranted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "verificationStatus" "CategoryVerificationStatus" NOT NULL DEFAULT 'VERIFIED',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" TEXT;

-- CreateIndex
CREATE INDEX "sub_categories_isCommunity_verificationStatus_idx" ON "sub_categories"("isCommunity", "verificationStatus");

-- CreateIndex
CREATE INDEX "sub_categories_creatorUserId_idx" ON "sub_categories"("creatorUserId");

-- AddForeignKey
ALTER TABLE "sub_categories" ADD CONSTRAINT "sub_categories_creatorUserId_fkey" FOREIGN KEY ("creatorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_categories" ADD CONSTRAINT "sub_categories_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
