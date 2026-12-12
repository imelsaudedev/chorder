-- CreateEnum
CREATE TYPE "SongRevisionSource" AS ENUM ('WEB', 'MCP', 'RESTORE');

-- CreateTable
CREATE TABLE "SongRevision" (
    "id" SERIAL NOT NULL,
    "songId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "source" "SongRevisionSource" NOT NULL DEFAULT 'WEB',
    "action" TEXT NOT NULL,
    "summary" TEXT,
    "authorId" TEXT,
    "authorName" TEXT,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SongRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SongRevision_songId_createdAt_idx" ON "SongRevision"("songId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SongRevision_songId_version_key" ON "SongRevision"("songId", "version");

-- AddForeignKey
ALTER TABLE "SongRevision" ADD CONSTRAINT "SongRevision_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SongRevision" ADD CONSTRAINT "SongRevision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
