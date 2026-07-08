-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "installSteps" TEXT[] DEFAULT ARRAY[]::TEXT[];
