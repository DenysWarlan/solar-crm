-- CreateTable
CREATE TABLE "InstallationAddress" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "label" TEXT,
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "city" TEXT NOT NULL,
    "region" TEXT,
    "postalCode" TEXT,
    "country" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstallationAddress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InstallationAddress_clientId_idx" ON "InstallationAddress"("clientId");

-- AddForeignKey
ALTER TABLE "InstallationAddress" ADD CONSTRAINT "InstallationAddress_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
