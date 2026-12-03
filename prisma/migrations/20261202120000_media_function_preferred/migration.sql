-- Pessoas preferenciais por função da mídia. Só adiciona coluna com padrão (sem DROP).
ALTER TABLE "MediaFunction" ADD COLUMN "preferred" JSONB NOT NULL DEFAULT '[]';
