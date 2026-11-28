-- CreateTable
CREATE TABLE "SongEmbedding" (
    "songId" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "embedding" DOUBLE PRECISION[],
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SongEmbedding_pkey" PRIMARY KEY ("songId")
);

-- AddForeignKey
ALTER TABLE "SongEmbedding" ADD CONSTRAINT "SongEmbedding_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song"("id") ON DELETE CASCADE ON UPDATE CASCADE;
