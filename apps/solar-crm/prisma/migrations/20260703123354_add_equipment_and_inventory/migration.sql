-- CreateEnum
CREATE TYPE "EquipmentCategory" AS ENUM ('SolarPanel', 'Inverter', 'Battery', 'MountingSystem', 'Optimizer', 'Cable');

-- CreateTable
CREATE TABLE "Equipment" (
    "id" TEXT NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "category" "EquipmentCategory" NOT NULL,
    "specs" JSONB NOT NULL DEFAULT '{}',
    "warrantyMonths" INTEGER,
    "price" DECIMAL(12,2) NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "total" INTEGER NOT NULL DEFAULT 0,
    "available" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "lowStockThreshold" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Equipment_category_idx" ON "Equipment"("category");

-- CreateIndex
CREATE INDEX "Equipment_archivedAt_idx" ON "Equipment"("archivedAt");

-- CreateIndex
CREATE INDEX "Equipment_manufacturer_idx" ON "Equipment"("manufacturer");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_equipmentId_key" ON "InventoryItem"("equipmentId");

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
