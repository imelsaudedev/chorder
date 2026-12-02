-- Camada de Mídia: só adiciona tabelas (sem DROP), seguro para o deploy.
CREATE TABLE "ServiceMedia" (
    "id" SERIAL NOT NULL,
    "serviceId" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ServiceMedia_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MediaFunction" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#6b7280',
    "usesColors" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "MediaFunction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ServiceMedia_serviceId_key" ON "ServiceMedia"("serviceId");
CREATE UNIQUE INDEX "MediaFunction_name_key" ON "MediaFunction"("name");

ALTER TABLE "ServiceMedia" ADD CONSTRAINT "ServiceMedia_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "MediaFunction" ("name", "color", "usesColors", "order") VALUES
  ('Áudio', '#3b82f6', false, 0),
  ('Projeção', '#10b981', false, 1),
  ('OBS', '#8b5cf6', false, 2),
  ('Luzes', '#f59e0b', true, 3);
