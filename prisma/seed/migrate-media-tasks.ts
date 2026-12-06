// Conversão da Mídia para tarefas por função (um cartão por função em cada item; os vários
// cartões de MIC de um item viram tarefas de um cartão MIC), nos cultos e nas ações
// pré-salvas dos modelos. Antes de gravar cada registro, guarda o dado original em
// `DataBackup` (motivo `MEDIA_TASKS_BACKUP_REASON`), na mesma transação.
// Restaurar: `npx tsx prisma/seed/restore-data-backup.ts` (simula; `--apply` grava).
//
// Idempotente: o que já está no formato novo não muda (nem ganha backup de novo).
// Regra da conversão e testes: lib/media-migration.ts.
//
// Uso:
//   npx tsx prisma/seed/migrate-media-tasks.ts           só mostra o que mudaria
//   npx tsx prisma/seed/migrate-media-tasks.ts --apply   grava (com backup)
//   ... --auto   no build da Vercel: grava só em produção (VERCEL_ENV=production; os
//                Previews usam o mesmo banco e não podem converter antes do merge) e nunca
//                derruba o deploy: se falhar, registra no log e segue (o app converte na
//                hora de mostrar e no primeiro salvamento).
import prisma from "../client";
import { MEDIA_TASKS_BACKUP_REASON, migrateServiceMediaData, migrateTemplateItems } from "../../lib/media-migration";

const auto = process.argv.includes("--auto");
const apply = process.argv.includes("--apply") || (auto && process.env.VERCEL_ENV === "production");

async function main() {
  if (auto && !apply) {
    console.log(`Mídia (tarefas por função): pulando fora da produção (VERCEL_ENV=${process.env.VERCEL_ENV ?? "?"}).`);
    return;
  }
  console.log(`Mídia (tarefas por função): ${apply ? "convertendo" : "simulando (use --apply para gravar)"}.`);

  let services = 0;
  let skipped = 0;
  for (const row of await prisma.serviceMedia.findMany({ select: { serviceId: true, data: true, updatedAt: true } })) {
    const result = migrateServiceMediaData(row.data);
    if (!result) {
      skipped++;
      console.warn(`  culto ${row.serviceId}: dado da Mídia inválido, ficou como está`);
      continue;
    }
    if (!result.changed) continue;
    services++;
    if (!apply) continue;
    const ok = await prisma.$transaction(async (tx) => {
      await tx.dataBackup.create({
        data: { kind: "ServiceMedia", refId: row.serviceId, reason: MEDIA_TASKS_BACKUP_REASON, data: row.data as object },
      });
      // Trava otimista: se alguém salvou a Mídia deste culto agora, não sobrescreve (o app converte depois).
      const { count } = await tx.serviceMedia.updateMany({
        where: { serviceId: row.serviceId, updatedAt: row.updatedAt },
        data: { data: result.data as object },
      });
      if (count === 0) throw new Error("conflito");
      return true;
    }).catch(() => false);
    if (!ok) {
      skipped++;
      console.warn(`  culto ${row.serviceId}: alterado durante a conversão, ficou como está`);
    }
  }

  let templates = 0;
  for (const row of await prisma.serviceTemplate.findMany({ select: { id: true, items: true } })) {
    const result = migrateTemplateItems(row.items);
    if (!result.changed) continue;
    templates++;
    if (!apply) continue;
    await prisma.$transaction([
      prisma.dataBackup.create({
        data: { kind: "ServiceTemplate", refId: row.id, reason: MEDIA_TASKS_BACKUP_REASON, data: row.items as object },
      }),
      prisma.serviceTemplate.update({ where: { id: row.id }, data: { items: result.items as object } }),
    ]);
  }

  console.log(
    `Mídia (tarefas por função): ${services} culto(s) e ${templates} modelo(s) ${apply ? "convertidos" : "seriam convertidos"}` +
      (skipped ? `; ${skipped} ficaram como estavam` : "") +
      "."
  );
}

main()
  .catch((err) => {
    console.error("Mídia (tarefas por função): a conversão falhou.", err);
    // No build, não derruba o deploy; rodado à mão, sai com erro.
    if (!auto) process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
