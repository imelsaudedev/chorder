# Contexto do projeto — chorder-alt

Fork do [chorder](https://github.com/henriquefreitassouza/chorder) adaptado para uso interno de uma comunidade de louvor. Ver `AGENTS.md` para arquitetura geral, stack e comandos de teste.

## O que é diferente do projeto original

- **Mudanças entram em `main` por Pull Request**: o remoto (`imelsaudedev/chorder`) rejeita push direto. Trabalhar em branch própria, abrir PR para `main` e esperar o check `CI / test` ficar verde. Ver "Fluxo de trabalho" abaixo.
- Deploy: **Vercel**. Produção é atualizada a cada merge em `main`; cada PR gera um deploy de **Preview** em HTTPS (serve para testar no celular).
- Banco de dados em **produção**: **Neon** (PostgreSQL serverless) com duas URLs (pooler + direta)
- Banco de dados **local**: PostgreSQL local em `localhost:5432`, banco `chorder` — o mesmo que o projeto original usa. Ver seção abaixo sobre conflito de migrations.
- Tema: azul da marca (`--secondary`) e laranja de destaque raro (`--accent`). Design system (tokens, escala, padrões de lista/filtros, plano do modo escuro): `docs/design-system.md` e a página `/design-system` (só Admin). Mudou um token ou padrão? Atualizar os dois.

## Fluxo de trabalho

1. `git switch -c <tipo>/<assunto> origin/main` — nunca commitar direto em `main`.
2. Antes de abrir o PR: `npx tsc --noEmit` e `yarn test` (ou `npx vitest run --project app`, que não precisa de banco).
3. `git push -u origin <branch>` e abrir o PR para `main`, com descrição em pt-BR.
4. Conferir o check `CI / test` e o deploy de Preview da Vercel; testar no preview quando a mudança é de UI/mobile.
5. Depois do merge, alinhar o `main` local: `git fetch origin && git reset --keep origin/main` (o `--keep` preserva alterações não commitadas).

**Vercel:**
- O Node.js do projeto é definido no painel (*Settings → Build and Deployment → Node.js Version*), hoje **24.x**. Quando uma versão é descontinuada, o deploy falha logo no início com a mensagem "Node.js Version … is discontinued" — a correção é no painel, não no código.
- O comando de build e o `ignoreCommand` vêm de `vercel.json` e sobrepõem o painel; "Overridden" nessas telas é esperado, não editar lá.
- O check `Vercel` do PR reflete o commit mais recente da branch; um deploy reexecutado de um commit anterior não o deixa verde.
- O preview pode usar o mesmo banco da produção: não salvar edições de músicas/cultos ao testar.

## Variáveis de ambiente

O projeto precisa de **duas** URLs do Neon:

```
DATABASE_URL=  # URL do pooler (para queries da app)
DIRECT_URL=    # URL direta sem "-pooler" (para prisma migrate deploy)
```

O `schema.prisma` usa `directUrl = env("DIRECT_URL")`. O Vercel tem ambas configuradas.

## Banco de dados local compartilhado com chorder

O `chorder` e o `chorder-alt` apontam para o **mesmo banco PostgreSQL local** (`chorder`). Como cada repo tem seu próprio histórico de migrations (migrations com timestamps e nomes diferentes para as mesmas colunas), o banco pode ficar em estado inconsistente quando se trabalha nos dois repos no mesmo ambiente.

**Diagnóstico:** `npx prisma migrate status` — mostra migrations pendentes e migrations no banco que não existem localmente.

**Solução local:** usar `prisma db push` em vez de `prisma migrate deploy`. O `db push` sincroniza o schema sem tocar no histórico de migrations, adicionando colunas faltantes sem reclamar de conflitos:

```bash
npx prisma db push --skip-generate
npx prisma generate          # se o dev server não estiver rodando
```

**Cuidado com perda de dados:** se o banco local tiver colunas/tabelas de outra branch (ex.: liturgia/planejamento de culto), o `db push` avisa que vai **apagá-las** ("There might be data loss"). Responder **não** e conferir antes, sem alterar nada: `npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script`. Se o diff só remove coisas e não falta nada para a branch atual, não precisa do `db push`.

**Não usar `prisma migrate deploy` localmente** neste repo quando o banco tiver migrations do chorder — vai falhar por conflito de histórico. O `migrate deploy` é usado apenas no Vercel (via `DIRECT_URL`) onde o banco é exclusivo deste fork.

## Comandos essenciais

```bash
yarn dev                    # dev server local (usa cross-env, roda nativo no Windows)
npx tsc --noEmit           # checar TypeScript — rodar antes de todo push
npx prisma migrate dev     # criar nova migration (ambiente limpo ou devcontainer)
npx prisma db push         # sincronizar schema no banco local (ambiente compartilhado com chorder)
npx prisma migrate deploy  # aplicar migrations no Neon em prod (usar DIRECT_URL)
```

## Padrões obrigatórios

### Zod para campos Prisma

| Tipo Prisma | Schema Zod | Tipo resultante |
|---|---|---|
| `String` | `z.string()` | `string` |
| `String?` | `z.string().nullable()` | `string \| null` |

**Nunca usar `.optional()`, `.nullish()`, `.transform()` ou `.default()` em schemas usados com `zodResolver`.** Causa split de tipos input/output que quebra o react-hook-form.

Para campos de texto opcionais no form (como URLs):
```ts
youtubeUrl: z.string().url().or(z.literal("")).nullable()
// defaultValues: youtubeUrl: arrangement?.youtubeUrl ?? ""
```

### Botões dentro de formulários

```tsx
<Button type="button" onClick={...}>  // sempre type="button" se não for submit
```

### Ações sem permissão: esconder, não desabilitar

O que a pessoa não pode usar **some** da tela (nada de botão apagado com dica: no celular a dica nem aparece). A regra é por **permissão**, não por login. Em componentes use `useViewer()` (`components/auth/ViewerProvider.tsx`, alimentado pelo layout com os perfis vindos de `getLiveUserAuth`, que já considera a simulação de perfis do Admin): `canEditSongs`, `canViewChurchServices`, `canSeeUsageStats`, `isAdmin`. Sem provedor (testes, histórias) vale o visitante. Esconder na tela **não é segurança**: a rota do servidor continua recusando (`requirePermission`, `requireSongEditor`). **Uso das músicas** ("Último uso", "Uso em liturgias", contagem) é só da equipe (`canSeeUsageStats`): o `/api/songs` só devolve esses dados à equipe e o `/stats` é só Admin.

### Cifra e referências dentro da liturgia

**Cifra da cópia ("Só nesta liturgia"):** quem edita a liturgia (dona, compartilhada com permissão de editar, ou equipe numa liturgia da igreja) pode salvar a cifra da *cópia* do arranjo que está nela, mesmo sem editar músicas. O servidor (`POST /api/arrangements/[id]?preserveMedia=true`, via `lib/arrangement-copy-access.ts`) só aceita se a cópia pertence a uma liturgia que a pessoa edita, e grava só a cifra: nunca a música (título, autor, letra), o original ou as mídias. **"Na liturgia e no original"** e **referências** (vídeo e áudio: adicionar, renomear, remover) são só de quem edita músicas (`canEditSongs`); os demais só ouvem e assistem, e o botão some quando não há referência. O lápis "Editar cifras" some para quem só visualiza a liturgia (`useCanEditService`).

### Quem conduz e quem prega

**Dirigente** pode ser mais de uma pessoa (liturgia da igreja e pessoal): tabela `ServiceLeader` (`userId` opcional + `name` + `order`), editada por `components/service/PeopleField`. Sem conta, entra só o nome (convidado). O texto `Service.worshipLeader` ("Hugo, Ana e Caio") é **derivado** da lista no `createOrUpdateService` (`lib/service-leaders.ts`) e é o que a lista, a busca e o `GET /api/services` leem; filtros e estatísticas usam `leaders` (um nome por pessoa). Culto antigo sem a lista vale como um dirigente sem conta (`leadersOf`) e vira lista no próximo salvamento: não há backfill. Apagar a conta mantém o nome (`onDelete: SetNull`). **Pregador, tema e texto não são da liturgia: ficam só no item Sermão do roteiro** (`metadata.preacher` + `metadata.preacherId` opcional, `label` = tema, `metadata.reference`); culto só de canções não tem pregador. A gaveta da liturgia e o "Editar dados" não pedem pregador. A lista, o cabeçalho do editor, a busca e os filtros leem do item por `lib/sermon-summary.ts` (vários sermões: pregadores juntos, tema e texto do primeiro). As antigas colunas `Service.preacher`, `sermonTheme` e `sermonReference` **não existem mais** (migration `20261128000000`); em produção estavam vazias ou repetiam o item Sermão. `ServiceListItem.preacher/sermonTheme/sermonReference` são só o resumo derivado do plano. `GET /api/people?q=&for=leader|preacher` devolve só id, nome e foto a qualquer pessoa logada (nunca e-mail); **a própria pessoa logada vem sempre primeiro** (`me`, marcada "você"; `lib/current-person.ts`), e ao **criar** uma liturgia ela já vem escolhida como dirigente (`ServicePlanDrawer` lê `useViewer().person`); com o campo vazio, depois dela, quem vem primeiro é quem **conduziu** (`ServiceLeader`) ou quem **pregou** (itens Sermão dos últimos 40 cultos publicados da igreja; item só com o nome vira conta se bater exatamente com o de alguém); `/api/admin/users` segue só do Admin.

### Cabeçalho da liturgia e Holyrics

Consulta (`ServiceHeader`) e edição (`ServicePlanHeader`) compartilham `ServiceMetaLines` (data, "Dirigido por"/"Conduzido por", "Sermão por"); a foto de quem prega vem em `preacherPeople`. Medidas em `docs/design-system.md`. **Apagar liturgia** fica só em "Editar dados" (`ServicePlanDrawer`, `onDelete`). **Holyrics** é de **Mídia e Admin** (`canUseHolyrics`): botão no cabeçalho, página `/admin/holyrics` (fica em `app/(main)/(holyrics)/`, fora do bloqueio de Admin de `app/(main)/admin/`) e o `PATCH /api/songs/[slug]` que só altera `holyricsId`.

### Admin

`/admin` é a tela inicial do Admin (`app/(main)/admin/page.tsx` + `components/admin/AdminHub.tsx`); as seções ficam em `components/admin/adminSections.ts` (seção nova = uma entrada ali) e o acesso é checado em `app/(main)/admin/layout.tsx`. Estatísticas moram em `/admin/stats` (`/stats` redireciona) e o Design system ficam fora do menu por enquanto, a coluna de seções do desktop é `AdminShell`/`AdminSubNav` (também em volta de `/admin/holyrics` quando quem acessa é Admin), Modelos de liturgia só aparecem no Admin, e `/admin/holyrics` continua fora do bloqueio de Admin porque a Mídia a usa. O critério de "lista, edição ou área do Admin" para a barra de navegação está em `lib/nav-routes.ts`. Páginas internas do Admin usam `PageTitleBlock` + `BackLink` "Admin". Antes de Admin fica **Notificações** (central única, ver "Central única de notificações"). O último item da barra de navegação é **Conta** (`NavBar/AccountMenu`: perfil, feedback, tema, simular perfis, sair) ou, para o visitante, **Entrar + Mais** (`GuestMenu`); `getAccountNavs` (`components/common/UserNav`) monta os dois e `MenuShell` troca gaveta (celular) por balão (lateral). Detalhes em `docs/design-system.md` §2.5.5.

### Camada de Mídia da liturgia

**Vocabulário na tela: "ação"** (botão "+ Ação", "Nova ação", "ações da Mídia"); uma ação tem **texto e, opcionalmente, um arquivo** (`{ text, file }`, só o nome; basta um dos dois; registros antigos sem `file` seguem válidos). No código a lista segue como `entries`. Aba **Mídia** do culto (`components/service/ServiceMediaView`, só liturgia da igreja; a aba **só aparece para Mídia e Admin**, para dar uma camada a menos de informação a quem não a usa no dia a dia: **é escolha de tela, não proibição**. O `GET .../media` segue aberto a quem vê a liturgia (o Roteiro pode consultar a camada, por exemplo para avisar antes de remover um aviso com notas da Mídia); só o `PUT` é de Mídia e Admin): notas e arquivos por item do roteiro e **equipe do dia**. Fica na tabela própria `ServiceMedia` (`data` = `{ entries: { [clientId do item]: Entry[] }, crew }`), **fora de `Service`**: salvar a Mídia não muda `Service.updatedAt` e salvar o plano não apaga as notas. **Notas de itens e avisos removidos do Roteiro não são apagadas**: ficam em "Removidos do Roteiro" na aba Mídia (Descartar apaga) e voltam sozinhas se o item ou aviso voltar (o id é estável). Cada ação guarda **de onde veio** (`labels[chave] = { title, aviso }`, gravado na hora de salvar a partir do plano atual): a seção mostra, por exemplo, `Aviso removido: "Escola dominical" · em Avisos` ou `Item removido: "Louvor de entrada"`. Chaves: `clientId` do item e `<clientId>#<idDoAviso>` nos itens de avisos (`lib/media-keys.ts`). **Avisos na aba Mídia**: cada aviso do Roteiro aparece numa lista, com as notas da Mídia embaixo (✓ quando tudo está feito); o botão "Editar avisos" abre uma gaveta com o `AvisosUnitForm` do Roteiro (reordenar, adicionar, remover, duração) e grava só em Salvar por `PATCH /api/services/[slugOrId]/avisos` (Mídia e Admin, `lib/service-avisos.ts`), que **mescla por id** (`lib/avisos-merge.ts`) sobre o plano atual em vez de trocar a lista: o aviso que outra pessoa adicionou no meio permanece, remover só vale se ninguém editou o aviso, e se os dois editaram o mesmo texto vale o do servidor (com aviso). Isso grava `Service.plan` (muda o `updatedAt`: quem edita o Roteiro vê "atualizado por outra pessoa" no próximo salvamento, como com qualquer outra edição). **O Roteiro avisa antes de remover** um item, bloco ou aviso que tem notas da Mídia (`ServicePlanEditor/mediaNotes.tsx`, lê o `GET .../media`, que é aberto a quem vê a liturgia). Quem edita: **Mídia e Admin** (`canEditServiceMedia`, `useViewer().canEditServiceMedia`); `GET/PUT /api/services/[slugOrId]/media` (trava otimista por `updatedAt`, 409 em conflito; o GET traz também as funções). **Funções** (`MediaFunction`: nome, cor hex, `usesColors`, ordem) são gerenciadas **pela própria Mídia** (e pelo Admin) em `/midia/configuracoes` (fora do bloqueio de Admin, como o Holyrics; atalho "Funções e cores" no rodapé da gaveta Equipe do dia) e também em `/admin/funcoes-midia`, as duas com o mesmo `components/media/MediaFunctionsClient`; API em `/api/media-functions` (`requireServiceMediaEditor`); função em uso não é removida. Renomear ou mudar a cor vale para todas as liturgias. Cada função tem **pessoas preferenciais** (`MediaFunction.preferred`, JSON `[{ userId | null, name }]`; a foto vem da conta na leitura): na equipe do dia aparecem primeiro, em "Preferenciais", e as demais continuam disponíveis (`PeopleField preferred`). O `GET .../media` devolve também `people` (foto e nome atuais de quem tem conta na equipe do dia) para as fotos nos cartões e no botão Equipe (as fotos tomam o lugar do ícone). A página de configurações recebe `?from=/services/<slug>` para o "voltar" ir à liturgia de origem (só caminhos de liturgia são aceitos). Arquivo guarda só o nome (Drive e PDF ficam para depois). **Pré-culto e pós-culto (só na Mídia)**: seções que não existem no Roteiro, cada uma com **um ou mais itens** (`data.extras.pre`/`pos`: `{ id, title, durationMin }`, em ordem; `.catch` faz formato inesperado valer como vazio). As ações de cada item ficam em `entries` na chave `@<id>` (`lib/media-keys.ts#mediaOnlyKey`; chaves com `@` nunca contam como "Removidos do Roteiro"). Horários em sequência a partir do culto (`lib/media-extras.ts#mediaOnlyRanges`): no pré-culto o último item termina quando o culto começa; no pós-culto o primeiro começa no término previsto. Divisor como o das seções ("Pré-culto", com "+ Item"); cada item com o ícone da aba Mídia (`MonitorPlay`), "Mídia" em preto no lugar do tipo (`UnitTypeLabel label`, medido por `TypeColumnProvider extraLabels`), título e "Editar" (gaveta `MediaExtraDrawer`: título e duração). Remover um item apaga as ações dele, com Desfazer. Rollback: o código anterior ignora `extras` (só títulos e durações se perdem) e mostra as ações em "Removidos do Roteiro". **Conversão no deploy e backup (dez/2026)**: o build roda `prisma/seed/migrate-media-tasks.ts --auto` depois do `prisma migrate deploy`. Ele converte a Mídia já salva (cultos e ações pré-salvas dos modelos) para tarefas, um cartão por função (`lib/media-migration.ts`), **só em produção** (`VERCEL_ENV=production`: os Previews usam o mesmo banco e não podem converter antes do merge), é idempotente e nunca derruba o deploy (se falhar, o app converte na hora de mostrar e no primeiro salvamento). Antes de gravar cada registro, guarda o original em `DataBackup` (motivo `midia-tarefas-por-funcao-2026-12`). Restaurar: `npx tsx prisma/seed/restore-data-backup.ts` (simula; `--apply` grava; usa a cópia mais antiga de cada registro; o que foi editado depois se perde). Em produção, só com autorização. **Comentários nas tarefas (dez/2026)**: conversa da equipe presa a uma **tarefa** da aba Mídia. Tabela própria `MediaComment` (`serviceId`, `taskId`, autor, texto, `editedAt`), **fora de `ServiceMedia`**: o servidor grava o autor a partir do login (ninguém comenta em nome de outro) e comentar não esbarra na trava otimista de quem edita a Mídia. API `GET/POST /api/services/[slugOrId]/media/comments` e `PATCH/DELETE .../comments/[id]` (`lib/media-comments-server.ts`): ver e escrever só Mídia e Admin, na liturgia que a pessoa enxerga; **editar só quem escreveu; apagar quem escreveu ou o Admin**. Tarefa removida esconde a conversa (o comentário continua no banco, preso ao id); o **Desfazer** (do cartão ou das tarefas removidas na gaveta) devolve a tarefa com o mesmo id e a conversa volta. Comentários de tarefas removidas de vez ficam órfãos no banco (limpeza para depois). **Central de conversas (dez/2026)**: ícone "Conversas" no **cabeçalho da liturgia** (`ServiceHeader/ConversationsButton`, em todas as abas, Mídia e Admin, só liturgia da igreja; pensado para receber depois comentários do Roteiro e das Cifras). Número azul = conversas **de que a pessoa participa** (comentou) com resposta não lida; novidade só nas dos outros = ponto cinza; equipe do dia não conta. Abre a central (`components/service/conversations/`): a partir de 1024px um painel ao lado que **empurra** a página (grade em `ClientPage`, `ConversationsLayout`), abaixo disso `ResponsiveModal`. Filtros Para você / Abertas / Resolvidas, "Marcar tudo como lido", abrir uma conversa leva até a tarefa (`data-media-task` na linha, troca para a aba Mídia). **Resolver é separado do ✓ da tarefa** e **comentário novo reabre** (na mesma transação do `POST .../comments`, que também marca como lida para quem escreveu). O balão da tarefa continua e **sempre abre o balão** (painel aberto ou fechado); a cor dele mostra o estado (`bubbleState`: preto, azul = novidade para você, vazado com ✓ = resolvida). O balão se prende à linha inteira da tarefa (`data-media-task`), não repete o texto dela no cabeçalho (só a função) e tem ícones de Resolver, central e Fechar; editar e apagar comentário ficam no menu ⋯; comentários seguidos da mesma pessoa em até 5 min se agrupam (`continuesPrevious`). No computador, o cabeçalho do balão tem o atalho "Abrir na central" (`PanelRight`), que fecha o balão e abre a conversa no painel; abrir um balão com o painel numa conversa faz o painel voltar para a lista (a mesma conversa não fica em dois lugares). Tabelas `ConversationState` (resolvida por quem/quando) e `ConversationRead` (até quando cada pessoa leu), chave `serviceId + kind + ref` (hoje `kind = "media-task"`, `ref` = id da tarefa; texto, não enum, para lugar novo não precisar de migration). **Tipos de conversa** (`lib/conversation-kinds.ts`): cada tipo diz quem o usa (`canUse`); o comentário também guarda o tipo (`MediaComment.kind`, padrão `"media-task"`; a referência segue na coluna e no campo `taskId` da API). As rotas checam a permissão do tipo pedido (sem `kind`, vale a Mídia: abas antigas continuam funcionando), a central junta os tipos que a pessoa usa e cada tipo informa no servidor quais referências ainda existem (`ACTIVE_REFS` na rota de conversas). Na tela, conversa = tipo + referência (`ConversationId`, `conversationKey`), e cada tipo monta seu alvo (título, detalhe, cor, ordem: `conversationTargets.ts`) e diz onde fica na página (`ConversationsProvider`). Tipo novo: entrada no registro, `ACTIVE_REFS`, alvo e seletor. **Conversas nos blocos da cifra (dez/2026)**: tipo `song-block`, para **Louvor, Mídia e Admin**; `ref` = `<arranjo da liturgia>:<uid do bloco>` (`songBlockRef`; o uid sobrevive aos salvamentos, ver "Id estável dos blocos"). Balão no cabeçalho de cada bloco **só na aba Cifras** (`ServiceView/useSongBlockComments`, `ColumnViewer` `renderUnitAction`/`unitAnchor` → `data-song-block`); **nunca no Modo Palco** nem na página da música. O mesmo balão das tarefas (`TaskComments` com `kind`, `anchorSelector`, `dotClassName`). Na central: título "Verso 2: primeira linha", detalhe "Cifras · música", depois das tarefas na ordem (`songBlockTargets`). Bloco apagado ou música fora do plano esconde a conversa (o comentário fica no banco). O ícone Conversas aparece para quem usa algum tipo (o Louvor passa a vê-lo, só com as conversas das Cifras); continua só em liturgia da igreja. Regras puras em `lib/conversations.ts`; API `GET/PATCH /api/services/[slugOrId]/conversations` (`read` com várias refs, `resolve`, `reopen`; mesma permissão dos comentários). Tarefa removida some da central. Rollback: o código anterior ignora as tabelas. "@" e e-mail ficam para depois. **Cartões, tarefas e cores**: em cada item há **uma ação (cartão) por função**, lado a lado; o que antes eram várias ações da mesma função são **tarefas** dela (`tasks`: `{ id, text, colors, file, done }`; tarefa precisa de texto ou arquivo; cor = id da paleta, cor livre `#rrggbb` (seletor do aparelho) ou meia/meia de duas, `azul/ambar`, `schemas/service-media.ts`; o Âmbar e o Azul-céu saíram da grade de escolha, com o Preto no lugar do Azul-céu, mas seguem válidos para o que já existe). Dado antigo com várias ações da mesma função aparece junto e é gravado junto no primeiro salvamento (`mergeByFunction`, aplicado em toda gravação da aba e ao semear pelo modelo); não há conversão em massa. Os campos antigos da ação (`text`, `file` = o primeiro arquivo, `colors` só com as 7 cores originais, `done`) **continuam gravados como espelho** (`lib/media-tasks.ts#withTasks`): o código anterior descarta a camada inteira se a validação falhar, então nunca pôr cor nova ou meia/meia no `colors` da ação. Ação antiga sem `tasks` vale como uma tarefa (`entryTasks`). As ações pré-salvas nos modelos seguem a mesma regra (uma por função, com `tasks`). **Reaproveitar tarefas**: "Copiar tarefas" no ⋮ do cartão guarda as tarefas só na tela (nada gravado); a gaveta de uma ação nova ganha "Colar" (preenche função e tarefas, com ids novos, para ajustar antes de salvar). O campo da tarefa sugere as já escritas na liturgia (`taskSuggestions`). **Layout da aba Mídia**: botão "Layout" ao lado do Equipe, com opções soltas só do aparelho e só desta aba (`ServiceMediaView/mediaLayout.ts`, chave `midia-layout:v1`; estado em `ClientPage`): nomes dos tipos, horário e duração, quem faz, caixas de seleção (desligadas, a tarefa só se lê) e colunas dos cartões. Equipe do dia usa `PeopleField kind="media"` (`/api/people?for=media`: quem tem o perfil Mídia vem primeiro). Padrão visual em `docs/design-system.md`.

### Ações da Mídia pré-salvas nos modelos

Cada item de um **modelo de liturgia** pode ter ações da Mídia pré-salvas (`ServiceTemplate.items.sections[].units[].media`, `[{ functionId, text, file, colors }]`, `schemas/service-media.ts#mediaSeedSchema`). Quem edita: **só o Admin** (o editor de modelos; uma pessoa da Mídia pode ter o perfil Admin). No editor, o bloco "Ações da Mídia" (`components/template/TemplateMediaActions`) aparece no painel do item só no modo modelo. Ao criar um culto **a partir** do modelo, `buildSectionsFromTemplate` põe as ações em `unit.mediaSeed` e `createOrUpdateService` (modo create) cria a camada da Mídia já preenchida (`buildSeedMediaData`: só funções que ainda existem, `done` falso, equipe vazia); `mediaSeed` **não entra no plano** (`stripUnitForPersistence` o descarta). Carregar um modelo num culto que já existe não semeia nada. **Salvar o modelo tem de devolver tudo o que `buildSectionsFromTemplate` lê** (`buildTemplateItems` em `lib/template-utils.ts`): se o editor não levar `media` de volta, salvar a estrutura apagaria as ações. Função da Mídia usada por um modelo não pode ser removida. O modelo não tem trava de conflito: dois Admins editando o mesmo modelo, vale o último a salvar.

### Perfis de liturgia (Igreja × Pessoal)

O que muda entre uma liturgia da igreja e uma pessoal (título obrigatório, modelos, pregador, "dirigente" × "quem conduz") fica em `lib/service-profile.ts`, derivado do `scope`. Telas e formulários consultam `serviceProfile(scope)` em vez de testar `scope === "PERSONAL"`. Perfil novo = entrada nova no registro. Título em branco é gravado como nulo e aparece como "Sem título". O registro também define os tipos de item do menu "Adicionar item" (pessoal: Música, Leitura, Oração, Fala, Outro), a seção inicial ("Roteiro", sem escolha de tipo) e o aviso ao salvar; o editor lê o perfil por `useServiceProfile()`.

### UI flutuante global (modais, players, toasts)

Componentes que precisam aparecer sobre Drawers e headers com `backdrop-filter` devem ser renderizados no **nível do layout raiz** via contexto React, não via `createPortal`. Drawers (vaul) têm listeners de captura no `document` que bloqueiam eventos em portais.

```tsx
// app/layout.tsx
<MeuProvider>
  {children}
  <MeuWidgetGlobal />
</MeuProvider>
```

### Central única de notificações

Item **Notificações** da barra (`/notifications`, `components/inbox/`), para quem usa algum tipo de conversa ou é Admin (`hasInbox`). Lista as **conversas de que a pessoa participa** (comentou) em todas as liturgias da igreja que ela enxerga (mesma regra das listas, `visibleServicesWhere`), de até `INBOX_PAST_DAYS` (45) dias atrás em diante, com resposta nova primeiro; embaixo, separadas, as **notificações do Admin** (novos cadastros, `lib/notifications.ts`). O número do item = conversas com resposta nova + notificações do Admin não lidas. Tudo vem de `GET /api/inbox` (`lib/inbox-server.ts`), que reaproveita as regras da central da liturgia (`summarizeConversations`) e `lib/conversation-refs-server.ts` (o que ainda existe e de que trata cada conversa, também usado pela rota de conversas da liturgia). A barra consulta a cada minuto com a aba visível e para após 30 min sem uso (`useInbox`); ler, resolver e comentar numa liturgia atualizam o número na hora. Tocar numa conversa abre `/services/<slug>?conversa=<tipo>|<ref>`: a liturgia abre a central nela, leva até a tarefa ou o bloco e tira o parâmetro do endereço (`OpenConversationFromLink`).

## Arquitetura: Modo Palco

Substituiu o fullscreen na página do culto (spec original e histórica em `docs/SPEC_MODO_PALCO.md`; o comportamento atual está aqui). Código em `components/service/StageMode/`.

- Entrada: botão `variant="secondary"` "Modo Palco" (ícone Maximize), pílula centralizada embaixo na tela do culto, nas abas **Roteiro e Cifras** (`StageEntryButton`). Pede **tela cheia real** (Fullscreen API) com fallback silencioso (iPhone/Safari não tem); sair pelo sistema fecha o Palco.
- **Três vistas** (Configurações → Mostrar): **Roteiro** (todos os itens, sem cifra; músicas em uma caixa com tom e comentário), **Cifras** (só músicas) e **Tudo** (músicas com cifra + itens). Entrar pela aba Roteiro abre em Roteiro (não é guardado); pela aba Cifras, Cifras ou Tudo conforme a última escolha (`modo-palco:showRoteiro`). Como o Palco vive em `ServiceView` (aba Cifras), a entrada pela aba Roteiro troca de aba sem guardar e volta na saída. Sem músicas, só existe o Roteiro.
- Vista **Roteiro** (para ler sobre o púlpito): fonte própria (`modo-palco:fontSizeRoteiro`, 21 por padrão), cabeçalho de uma linha (sem mapa), sem rolagem automática nem visão geral; no lugar do play, o **relógio** (`useClock`), que não some. O ⚙ some após 3s e um toque o traz. Setas e pedal rolam 70% da tela.
- Rolagem contínua. Em **Tudo** os itens aparecem como `StageRoteiroItem` (tipo | horário previsto · duração; título; quem faz; conteúdo — os horários chegam por `RoteiroTimesContext`), a rolagem pausa em cada um e há vão de 2em entre música e conjunto de itens.
- Cabeçalho: título, mapa da música e só o ✕ (sair). Altura fixa. O mapa (`SongMap fit fitLarge`) destaca o bloco que está sendo visto na rolagem (`ArrangementViewHandle.unitAt`).
- Do `md` em diante os cantos vão para as bordas, com rótulo; a barra fica a 16px do rodapé (32px a partir de `sm`), como os flutuantes fora do Palco.
- Controles flutuantes embaixo, em **posições fixas** (nada salta ao mudar de estado; o que não vale fica `invisible`): canto esquerdo troca Rolagem/Visão geral (botão "Cifra inteira"/"Rolagem": ícone e rótulo mostram o destino), centro play/pausa (pílula), canto direito Configurações (Popover). − e + só aparecem **enquanto rola**, e aí os cantos somem (o ✕ fica). Na visão geral o centro é a posição `n/N`, ‹ › ficam no lugar de − +, e os controles de baixo ficam sempre na tela e a música encaixa acima deles. Tocar na metade esquerda volta e na direita avança. Padrão em `docs/design-system.md`.
- **Visão geral** (`StageOverview`): a música inteira numa tela, com encaixe automático de colunas × densidade. Constantes (piso 11px, conforto 14px, 300px/coluna, ≤70% de altura para 1 coluna, tolerância 1px) **ainda sem calibração em aparelho**. Ajustes manuais por música (colunas, fonte, densidade, cada um com Auto). Navegação por ‹ n/N ›, toque na metade esquerda ou direita, setas/PageUp/PageDown e deslizar na vertical. Voltar para a rolagem retorna ao mesmo ponto, se for a mesma música.
- Esconde a navegação via classe `stage-mode-active` em `<html>` + `.stage-mode-hidden` nos elementos a esconder (ver `app/globals.css`). **Não existe mais** `fullscreen-hidden` nem `:fullscreen`. A área rolável usa `no-scrollbar` (sem barra visível) para alinhar com cabeçalho e rodapé.
- Persistência só no aparelho (`localStorage`, via `hooks/useLocalStorageState`), chaves `modo-palco:*`: `fontSize` (fonte única), `showRoteiro`, `layout`, `mode` (Cifra/Letra/Convenções/Texto, único para todas as músicas, no popover de Configurações), `<arranjo>:scrollSpeed` e `<arranjo>:overview`. O **tom** também é só do aparelho, mas fora do prefixo `modo-palco:` porque vale na tela do culto e no Palco: `culto-tom:<arranjo>` (`components/service/ServiceView/useServiceTransposes.ts`). O tom do culto (`semitoneTranspose`, no banco) é decidido em grupo e ninguém o altera por aqui; o ajuste de cada pessoa guarda `{ value, base }` e deixa de valer se o tom do culto mudar (`base` diferente). O seletor de tom mostra um ponto e "Voltar ao do culto" quando o do aparelho difere do culto.
- Tela sempre ligada: `useWakeLock` (API nativa, **só funciona em HTTPS**; em HTTP aparece o aviso de que a tela pode apagar). Testar no Preview da Vercel ou num túnel HTTPS, não por `http://<ip>:3000`.
- Atualização automática: `hooks/useAutoRevalidate.ts` reconsulta (SWR `mutate`) a cada ~20s, só com a aba visível e com rede, o culto (`ServiceView` e Palco) e a cifra da página da música, para uma correção feita em outro aparelho aparecer sem recarregar. Pausa com edição com alterações abertas e com a **rolagem automática do Palco ligada** (o Palco avisa por `onAutoScrollChange`); volta na consulta seguinte. Para também após **30 min sem interação** (toque, clique, tecla, roda) para uma aba esquecida não manter o Neon acordado; ao voltar a usar a tela, consulta na hora. Ainda não cobre a aba Roteiro nem as listas. Cada consulta acorda o Neon (serverless).
- Atalhos de teclado e pedal (`useStageKeyboard`): ↑ ← PageUp música anterior e ↓ → PageDown próxima (pedal de dois botões manda um desses pares; na visão geral trocam de tela); + e − velocidade da rolagem automática; Espaço ou Enter ligam e pausam. Tecla repetida (pedal segurado) não pula várias músicas. Ignorados em campos, janelas e com Ctrl/Cmd/Alt; Espaço e Enter ficam com o botão que estiver em foco.
- Botão voltar: entrar no modo empilha uma entrada no histórico (`useStageModeHistory`); voltar fecha o modo antes de sair da página.
- Rolagem automática: `requestAnimationFrame` com acúmulo de fração de pixel (`computeScrollStep`); para no divisor da próxima música (aparece "Toque para continuar") e retoma sozinha depois de rolagem manual. **Tocar na cifra** liga e pausa **na hora** (não há gesto de dois toques: a espera por um segundo toque atrasava a pausa; a velocidade muda por − +, teclado ou pedal). Enquanto rola há uma moldura azul, e a velocidade aparece no meio da tela ao mudar (botões, como minimizar bloco, e o toque que fecha as Configurações não contam). Velocidades 0.15x–1x, base em `useAutoScroll.ts`.
- Blocos podem ser minimizados (chevron no cabeçalho do bloco), também no Palco; estado no aparelho em `collapsed-units:v2:<arrangementId>` pelo **uid do bloco** (`hooks/useCollapsedUnits.ts`): reorganizar ou editar a cifra não troca o bloco minimizado. A lista antiga por posição (`collapsed-units:<arrangementId>`) é convertida na primeira leitura e fica guardada para o caso de rollback.

## Tipos de item do roteiro

Os itens que não são música só existem no JSON `Service.plan` (e em `ServiceTemplate.items`); quem valida o tipo é o Zod (`schemas/service-unit.ts`). **Tipo novo não precisa de migration**: o enum `ServiceUnitType` do Prisma é da tabela antiga `ServiceUnit` e não deve ser alterado (não tem nem `OUTRO`). Pontos que listam os tipos: `schemas/service-unit.ts`, `prisma/models.ts`, `unitConfig.ts`, `unitSummary.ts`, `ServiceItemForms.tsx`/`ServiceItemPanel.tsx`, `lib/service-profile.ts`, `lib/friendly-save-error.ts`, as cores `--unit-*` em `app/globals.css`. **Cuidado com rollback de deploy**: o código anterior a um tipo recusa salvar a liturgia que o tenha. Para Vídeo e Encenação há `prisma/seed/rollback-video-encenacao.ts` (converte em Outro sem perder o que aparece; sem `--apply` só simula). Campos de tipo novo usam os nomes já existentes (`label`, `metadata.description`, `metadata.speaker`) para a conversão não perder nada. **Admin → Tipos de item** (`/admin/tipos-de-item`, `components/admin/ItemTypesClient`): o Admin muda **nome, tom da cor e ordem** de cada tipo; não cria nem remove. Fica na tabela `ServiceItemTypeSetting`, que só guarda o que difere do padrão do código (`unitConfig.ts`: `label`, `hue`, `colorStyle`, `DEFAULT_TYPE_ORDER`). Na tela, nomes e ordem vêm de `useUnitTypes()` (`UnitTypesProvider`, alimentado pelo layout principal com `getItemTypeSettings`, em cache com a tag `item-type-settings`, invalidada ao salvar); **não ler `UNIT_CONFIG[...].label` direto em componente**. Cores: o Admin escolhe só o tom; claro e escuro saem de `lib/item-type-colors.ts` (mesma regra da paleta; o teste confere que reproduz os tokens do `globals.css`), e o layout injeta só os tokens `--unit-*` alterados. Sem a tabela (rollback) ou com o banco fora, valem os padrões. Os textos de chamada ("Adicione uma fala") não acompanham o nome ajustado.

## Checklist ao adicionar campo a um modelo Prisma

1. `prisma/schema.prisma` — adicionar campo
2. Rodar `npx prisma migrate dev` — criar migration
3. `schemas/arrangement.ts` (ou schema correspondente) — adicionar campo Zod
4. `components/.../useXxxForm.ts` — adicionar ao `defaultValues`
5. `prisma/data.ts` — adicionar ao select/update
6. `mock/*.ts` — adicionar campo em todos os objetos
7. `**/*.stories.tsx` e `**/*.test.tsx` — adicionar campo em objetos inline
8. Rodar `npx tsc --noEmit` — zero erros antes de commitar

**Busca rápida para encontrar todos os pontos de impacto:**
```bash
grep -r "ClientArrangement\|isServiceArrangement" --include="*.ts" --include="*.tsx" -l
```

## Arquitetura: service arrangements

Service arrangements são **cópias** dos originais (`isServiceArrangement: true`, `originalArrangementId`). Ao adicionar um campo novo, decidir:

- **Congelado** (copiado no momento de adicionar ao service): tom, nome
- **Ao vivo** (sempre resolve do original): URLs de referência, conteúdo editorial

Para campos "ao vivo", resolver no `retrieveService` em `prisma/data.ts`:
```ts
originalArrangement: { select: { campoNovo: true } }
// ...
campoNovo: unit.arrangement.campoNovo ?? unit.arrangement.originalArrangement?.campoNovo ?? null
```

## Id estável dos blocos da cifra (`SongUnit.uid`)

Salvar a cifra apaga e recria as linhas de `SongUnit` (`deleteMany` + `createMany`), então o `id` do banco muda a cada salvamento. O **`uid`** (texto, UUID) vai junto com o bloco e o identifica entre salvamentos: é a âncora dos blocos minimizados e dos futuros comentários no bloco. Regras (`lib/song-unit-uid.ts`):
- O banco tem valor padrão (`gen_random_uuid()`): quem grava sem uid (seeds, e2e, código anterior num rollback) continua funcionando. **Sem índice único**: o código garante que não se repete no arranjo (`withUnitUids`).
- `songUnitSchema` exige o uid; as rotas de arranjo preenchem o que faltar **antes** de validar (`normalizeBodyUnitUids`), para abas abertas antes de um deploy e rascunhos de liturgia continuarem salvando. No plano da liturgia o uid é opcional (`embeddedArrangementSchema`) e `syncPlanArrangements` preenche.
- Bloco novo e **bloco duplicado** ganham uid novo (`unitListOperations.ts`); o formulário já começa com uid em todos (`defaultArrangementValues`, `ServiceSongUnitEditForm`), para não nascer "alterado".
- A **cópia da liturgia herda os uids do original** (cópias criadas antes do uid existir têm uids próprios). **Duplicar o arranjo** gera uids novos.
- No cliente o tipo é opcional (`ClientSongUnit.uid?`): dados guardados no aparelho podem não ter.

## O que NÃO incluir no tsconfig

Scripts em `prisma/seed/` têm imports locais e caminhos absolutos Windows que não existem no Vercel. Já estão excluídos em `tsconfig.json`:

```json
"exclude": ["node_modules", "prisma/seed"]
```

Manter essa exclusão ao adicionar novos scripts de seed.

## Mensagens de commit

Sempre em **português (pt-BR)**.
