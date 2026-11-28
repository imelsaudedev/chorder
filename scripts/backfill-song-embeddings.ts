/**
 * Indexa (ou atualiza) os embeddings de todas as músicas ativas no banco.
 * Idempotente: pula músicas cujo contentHash já está atualizado.
 *
 * Uso:
 *   npx tsx scripts/backfill-song-embeddings.ts
 */
import prisma from "@/prisma/client";
import { isSemanticSearchConfigured, syncSongEmbedding } from "@/lib/song-embeddings";

const DELAY_MS = 250;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  if (!isSemanticSearchConfigured()) {
    console.error("GEMINI_API_KEY não configurada. Defina a variável no .env antes de rodar.");
    process.exit(1);
  }

  const songs = await prisma.song.findMany({
    where: { isDeleted: false },
    select: { id: true, title: true },
    orderBy: { id: "asc" },
  });

  console.log(`Verificando embeddings para ${songs.length} músicas ativas...`);

  let updated = 0;
  let unchanged = 0;
  let failed = 0;

  for (let i = 0; i < songs.length; i++) {
    const song = songs[i];
    try {
      const res = await syncSongEmbedding(song.id);
      if (res.status === "updated") {
        updated++;
        if (updated % 20 === 0) {
          console.log(`Progresso: ${i + 1}/${songs.length} (${updated} atualizadas, ${unchanged} inalteradas)`);
        }
        await sleep(DELAY_MS);
      } else if (res.status === "unchanged") {
        unchanged++;
      }
    } catch (err) {
      failed++;
      console.error(`Erro na música #${song.id} (${song.title}):`, err);
      // Pequena pausa extra em caso de rate limit (429)
      await sleep(2000);
    }
  }

  console.log(
    `Concluído! Total: ${songs.length} | Atualizadas: ${updated} | Já atualizadas: ${unchanged} | Erros: ${failed}`
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
