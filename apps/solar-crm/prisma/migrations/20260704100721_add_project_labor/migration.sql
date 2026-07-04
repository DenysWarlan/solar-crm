-- CreateTable
CREATE TABLE "ProjectLabor" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectLabor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectLabor_projectId_idx" ON "ProjectLabor"("projectId");

-- AddForeignKey
ALTER TABLE "ProjectLabor" ADD CONSTRAINT "ProjectLabor_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
