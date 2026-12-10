-- Conversas de outros lugares além da Mídia: o tipo da conversa no comentário. O padrão mantém o que já existe
-- (e o que o código anterior gravar, num rollback) como conversa de tarefa da Mídia.
ALTER TABLE "MediaComment" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'media-task';
