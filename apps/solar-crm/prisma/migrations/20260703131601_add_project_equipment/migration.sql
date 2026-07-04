-- CreateTable
CREATE TABLE "ProjectEquipment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPriceSnapshot" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectEquipment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectEquipment_projectId_idx" ON "ProjectEquipment"("projectId");

-- CreateIndex
CREATE INDEX "ProjectEquipment_equipmentId_idx" ON "ProjectEquipment"("equipmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectEquipment_projectId_equipmentId_key" ON "ProjectEquipment"("projectId", "equipmentId");

-- AddForeignKey
ALTER TABLE "ProjectEquipment" ADD CONSTRAINT "ProjectEquipment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectEquipment" ADD CONSTRAINT "ProjectEquipment_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
