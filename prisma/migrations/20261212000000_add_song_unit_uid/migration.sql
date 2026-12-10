-- Id estável do bloco da cifra. Os blocos existentes ganham um uid agora; quem grava sem ele (código anterior
-- num rollback, seeds) recebe um do banco. Sem índice único: o app garante que não se repetem no arranjo.
ALTER TABLE "SongUnit" ADD COLUMN "uid" TEXT NOT NULL DEFAULT (gen_random_uuid())::text;
