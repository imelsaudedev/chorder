-- CreateTable
CREATE TABLE "ServiceItemTypeSetting" (
    "type" TEXT NOT NULL,
    "label" TEXT,
    "hue" INTEGER,
    "order" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceItemTypeSetting_pkey" PRIMARY KEY ("type")
);

