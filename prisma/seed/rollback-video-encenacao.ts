// Só para rollback: se for preciso voltar a um deploy ANTERIOR aos tipos Vídeo e
// Encenação, rodar isto antes (ou logo depois) de restaurar o deploy. O código
// antigo não conhece esses tipos e recusaria salvar a liturgia que tiver um deles.
//
// Converte Vídeo e Encenação em Outro em `Service.plan` e `ServiceTemplate.items`
// (regra e testes em lib/item-types-rollback.ts). Idempotente.
//
// Por padrão só mostra o que mudaria. Para gravar: `--apply`.
// Em produção, só com autorização e com a DIRECT_URL do Neon.
// Gravar o plano atualiza `Service.updatedAt` (quem estiver editando verá
// "atualizado por outra pessoa" ao salvar).
//
// Uso: npx tsx prisma/seed/rollback-video-encenacao.ts [--apply]
import prisma from "../client";
import { convertNewItemTypes } from "../../lib/item-types-rollback";

async function main() {
  const apply = process.argv.includes("--apply");

  const services = await prisma.service.findMany({ select: { id: true, slug: true, plan: true } });
  const templates = await prisma.serviceTemplate.findMany({ select: { id: true, name: true, items: true } });

  let total = 0;
  for (const service of services) {
    const result = convertNewItemTypes(service.plan);
    if (!result) continue;
    total += result.converted;
    console.log(`Liturgia ${service.slug ?? service.id}: ${result.converted} item(ns)`);
    if (apply) await prisma.service.update({ where: { id: service.id }, data: { plan: result.json as object } });
  }
  for (const template of templates) {
    const result = convertNewItemTypes(template.items);
    if (!result) continue;
    total += result.converted;
    console.log(`Modelo "${template.name}": ${result.converted} item(ns)`);
    if (apply) {
      await prisma.serviceTemplate.update({ where: { id: template.id }, data: { items: result.json as object } });
    }
  }

  console.log(
    total === 0
      ? "Nenhum Vídeo ou Encenação encontrado."
      : apply
        ? `${total} item(ns) convertidos em Outro.`
        : `${total} item(ns) seriam convertidos. Rode com --apply para gravar.`
  );
}

main().finally(() => prisma.$disconnect());
