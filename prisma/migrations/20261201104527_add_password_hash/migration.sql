-- AlterTable
ALTER TABLE "Label" ADD COLUMN     "passwordHash" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "passwordHash" TEXT;

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "passwordHash" TEXT;
