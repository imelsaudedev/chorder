// Restaura o que uma conversão de dados guardou em `DataBackup`: devolve a cada registro
// (ServiceMedia por culto, ServiceTemplate por modelo) o dado de antes da conversão. Usa a
// cópia mais antiga de cada registro com o motivo dado (a de antes da primeira conversão).
//
// Atenção: o que foi editado depois da conversão nesses registros se perde (volta ao de
// antes). Em produção, só com autorização e com a DIRECT_URL do Neon. Restaurar a Mídia
// sem voltar o deploy faz o app converter de novo na primeira gravação.
//
// Uso:
//   npx tsx prisma/seed/restore-data-backup.ts                      só mostra o que voltaria
//   npx tsx prisma/seed/restore-data-backup.ts --apply              grava
//   npx tsx prisma/seed/restore-data-backup.ts --reason <motivo>    outro motivo (padrão: o da Mídia)
import prisma from "../client";
import { MEDIA_TASKS_BACKUP_REASON } from "../../lib/media-migration";

const apply = process.argv.includes("--apply");
const reasonAt = process.argv.indexOf("--reason");
const reason = reasonAt > -1 ? process.argv[reasonAt + 1] : MEDIA_TASKS_BACKUP_REASON;

async function main() {
  const rows = await prisma.dataBackup.findMany({ where: { reason }, orderBy: { id: "asc" } });
  // A cópia mais antiga de cada registro.
  const first = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const key = `${row.kind}:${row.refId}`;
    if (!first.has(key)) first.set(key, row);
  }
  console.log(`Backup "${reason}": ${first.size} registro(s). ${apply ? "Restaurando." : "Simulando (use --apply para gravar)."}`);

  for (const row of first.values()) {
    console.log(`  ${row.kind} ${row.refId} (copiado em ${row.createdAt.toISOString()})`);
    if (!apply) continue;
    if (row.kind === "ServiceMedia") {
      await prisma.serviceMedia.update({ where: { serviceId: row.refId }, data: { data: row.data as object } });
    } else if (row.kind === "ServiceTemplate") {
      await prisma.serviceTemplate.update({ where: { id: row.refId }, data: { items: row.data as object } });
    } else {
      console.warn(`    tipo desconhecido (${row.kind}), pulado`);
    }
  }
  console.log(apply ? "Pronto." : "Nada foi gravado.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
