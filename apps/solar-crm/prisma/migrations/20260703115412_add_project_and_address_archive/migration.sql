-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('NewLead', 'Contacted', 'OfferSent', 'ContractSigned', 'InstallationPlanned', 'InProgress', 'Completed', 'Cancelled');

-- AlterTable
ALTER TABLE "InstallationAddress" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "installationAddressId" TEXT NOT NULL,
    "capacityKw" DECIMAL(10,2) NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'NewLead',
    "installDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Project_clientId_idx" ON "Project"("clientId");

-- CreateIndex
CREATE INDEX "Project_installationAddressId_idx" ON "Project"("installationAddressId");

-- CreateIndex
CREATE INDEX "Project_status_idx" ON "Project"("status");

-- CreateIndex
CREATE INDEX "Project_installDate_idx" ON "Project"("installDate");

-- CreateIndex
CREATE INDEX "InstallationAddress_archivedAt_idx" ON "InstallationAddress"("archivedAt");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_installationAddressId_fkey" FOREIGN KEY ("installationAddressId") REFERENCES "InstallationAddress"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
