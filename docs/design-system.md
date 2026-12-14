# Design system do chorder-alt

Documento vivo: descreve o que **está no código hoje** e o que está **planejado** (marcado como tal).
A demonstração visual fica em `/design-system` (`app/design-system/page.tsx`). O estudo que originou a escala
e o ritmo vertical está em `docs/estudo-hierarquia-visual.md` (histórico; este documento o substitui como referência).

Atualizado após o #97 (13/11/2026). Ao mudar um token ou um padrão, atualize aqui e na página `/design-system`.

**Organização** (como Carbon e Atlassian): começar, fundamentos (layout, espaço, tipografia, cor, movimento),
componentes (peças genéricas), padrões (peças combinadas numa tela) e o que é só do app (liturgia, Mídia, cifra, Palco).

## 1. Começar

### 1.1 Identidade

- **Cor da marca:** azul, no token `--secondary` (`hsl(221 83% 53%)`). É a cor de ação, de destaque e de foco (`--ring`).
  A frase antiga "emerald no lugar de azul" não vale mais; o verde-esmeralda sobrou só em alguns ícones e estados (ver 6).
- **Destaque secundário:** laranja, em `--accent` (`hsl(23 100% 60%)`), uso raro.
- **Neutros:** `--foreground` (texto), `--muted-foreground` (texto de apoio), `--border`. Textos de título usam `--primary`
  (quase preto), não `--foreground`.

### 1.2 Regras de uso (para código novo)

1. Use **tokens semânticos** (`bg-background`, `text-muted-foreground`, `border-border`, `bg-secondary/10`...). Não use cor da paleta
   (`zinc-*`, `emerald-*`, `bg-white`, `text-white`) em UI nova, a menos que esteja em `unit-colors.ts` / `unitConfig.ts`.
2. Espaços nos degraus de 4px; margem lateral sempre por `px-page`; ritmo vertical pelos tokens de 4.
3. Tipografia por **variante do `Text`**; mínimo de 12px.
4. Lista = cartão (4); filtros = barra sticky (4); ação principal no cabeçalho + flutuante no celular.
5. Verifique contraste (≥ 4,5 para texto; ≥ 3 para ícone e borda funcional) e a quebra de texto no celular.
6. Mudou um token ou padrão? Atualize este documento e `/design-system`.

## 2. Fundamentos

### 2.1 Layout e grade

Margem lateral única das telas: `--page-x` (tabela em 2.2). **A escrever:** pontos de quebra, colunas, largura máxima
do conteúdo e áreas seguras.

### 2.2 Espaço

Base de 4px; degraus preferidos: **4, 8, 12, 16, 24, 32, 48**.

#### Tokens (`app/globals.css`)

| Token | Mobile / sm / lg | Utilitário | Uso |
|---|---|---|---|
| `--page-x` | 20 / 32 / 48 | `px-page`, `-mx-page`, `scroll-px-page` | margem lateral única das telas |
| `--space-title-bottom` | 24 | `pb-[var(--space-title-bottom)]` | do título até o primeiro elemento |
| `--space-section` | 32 | `mt-[var(--space-section)]` | entre seções |

#### Ritmo vertical de uma tela de lista (Músicas e Liturgias)

```
topo
  ↓ 32 no celular (sem linha do voltar); no desktop, posição fixa do h1 (88px: 20 + linha de 36 + 32)
título (PageTitleBlock)  [ações à direita, na linha do título]
  ↓ --space-title-bottom (24)
Section ─ h2
  ↓ 16                      (Section: mt-4 nos filhos)
barra de filtros             (sticky; py-2 interno)
  ↓ 24 até a lista          (8 do py-2 + mb-4)
lista (cartão)
  ↓ 32 (--space-section) até a próxima seção
```

- Do h2 até os filtros são **16px visuais** nas duas listas (em Músicas o h2 "Todas as músicas" tem `mb-2`, que somado
  ao `py-2` da barra dá 16; em Liturgias a barra leva `-mt-2` para compensar o `mt-4` do `Section`).
- Dos filtros até a lista, **24px visuais** (`py-2` + `mb-4` da barra).

### 2.3 Tipografia (componente `Text`)

- **Fontes** (`app/fonts.ts`, via `next/font/local`, arquivos em `app/fonts/`; sem buscar no Google no build):

| Papel | Fonte | Classe | Pesos carregados |
|---|---|---|---|
| Corpo e interface | IBM Plex Sans | `font-sans` | 400, 500, 600, 700 |
| Títulos e números de destaque | Space Grotesk | `font-display` | **só 600** |
| Texto editorial | IBM Plex Serif | `font-serif` | 400–700 |
| Código e valores técnicos | IBM Plex Mono | `font-mono` | 400–700 |

  Como a Space Grotesk só carrega o peso 600, `font-display` **sempre sai em semibold**; para um título leve use
  `font-sans`. Se for preciso outro peso do display, adicione em `app/fonts.ts` (afeta o app todo).

Escala de ~1,25 entre degraus, piso de 12px. O componente é `components/common/Text`; use a **variante**, não o tamanho solto.

| Variante | Mobile / sm / lg | Peso e fonte | Para quê |
|---|---|---|---|
| `heading-xl` (h1) | 28 / 32 / 40 | display 600 | título de página |
| `heading-lg` (h2) | 20 / 22 / 24 | display 600 | título de seção |
| `heading-md` (h3) | 16 / 17 / 18 | display 600 | subtítulo |
| `heading-sm` | 16 | display 600 | título de item (linha, card), barras de edição |
| `body` | 16 | sans 400 | texto corrido |
| `label` | 14 | sans 500 | rótulo de campo, metadado |
| `caption` | 14 | sans 400, `muted-foreground` | texto secundário |
| `overline` | 12 | sans 600, caixa alta, `secondary` | categorias |

Regras: a interface vive em 14px; metadados e legendas, 12px; **evitar 9–11px** (há 35 usos de `text-[Npx]`, ver 8);
números de destaque (data nas listas) usam `font-display` no corpo do título.

### 2.4 Cores

Definidos em `app/globals.css` (`:root`) e expostos ao Tailwind em `@theme inline`.

| Token | Claro (hoje) | Uso |
|---|---|---|
| `--background` / `--card` / `--popover` | `hsl(0 0% 100%)` | fundos de página, cartão e menu |
| `--foreground` | `hsl(224 84% 4.9%)` | texto principal |
| `--primary` | `hsl(0 0% 9%)` | títulos, botão principal, texto forte |
| `--secondary` | `hsl(221 83% 53%)` | **azul da marca**: ações, selos, faixas, foco |
| `--accent` | `hsl(23 100% 60%)` | destaque raro (laranja) |
| `--muted` | `hsl(215 16% 72%)` | fundos e linhas neutras |
| `--muted-foreground` | `hsl(215 14% 48%)` | `#a1a1aa` |
| `--destructive` | `hsl(0 84.2% 60.2%)` | erro e ações destrutivas |
| `--border` / `--input` | `hsl(0 0% 89.8%)` | `#2e2e33` |
| `--ring` | `hsl(221 83% 53%)` | anel de foco |
| `--radius` | `0.5rem` | base; `rounded-md` = −2px, `rounded-sm` = −4px |

**Estados** (cada um com sólido, `-foreground`, `-subtle` fundo suave, `-muted` fundo médio, `-border` e `-text`):
`danger` (erro), `warning` (aviso), `success` (sucesso) e `info`. Faixa ou selo de aviso: `bg-warning-subtle`
`border-warning-border` `text-warning-text` (claro: `#fffbeb`, `#fde68a`, `#92400e`). Não existe `warning-bg`.

Variações do azul que o app já usa como "tokens por transparência": `secondary/5` (cartão das próximas liturgias),
`secondary/10` (faixa de mês, selo), `secondary/15` (divisor), `secondary/20` (halo), `secondary/40` (trilho).

### 2.5 Modo escuro


#### 2.5.1 Estado hoje
**Pronto e revisado (etapas 3 e 4).** O `.dark` usa a paleta de 2.5.2 (marca azul), com `color-scheme`. O `ThemeProvider` (`components/common/Theme`) guarda a escolha em `localStorage` (`theme`) e um script inline no `<head>` aplica a classe `dark` antes da pintura. **O padrão é Sistema** (`DEFAULT_THEME` em `lib/theme.ts`; era Claro até a revisão da etapa 4, trocado em 16/11/2026). O alternador (6.5) está na barra lateral e na barra inferior do celular. Não conferidos no escuro: modais e drawers em 390px e a administração do catálogo (ver 6).

#### 2.5.2 Paleta base (neutros acinzentados, sem tom azulado: decidido em 13/11/2026)
Os neutros do escuro são cinzas quase puros (família zinc); só a marca (`secondary`) e os estados trazem cor. O protótipo
(`docs/prototipo-cifras/cabecalho-e-edicao.html`) tinha superfícies azuladas; elas foram neutralizadas. Mapeada para os tokens existentes:

| Token | Claro | Escuro proposto | Contraste |
|---|---|---|---|
| `--background` | `hsl(0 0% 100%)` | `#111113` | — |
| `--card` | `hsl(0 0% 100%)` | `#18181b` | — |
| `--popover` | `hsl(0 0% 100%)` | `#1f1f23` | — |
| `--foreground` / `--primary` | quase preto | `#f4f4f5` | 17,1 sobre o fundo |
| `--muted-foreground` | `hsl(215 14% 48%)` | `#9aa9bf` · `hsl(216 22% 67.6%)` | 7,8 |
| `--border` / `--input` | `hsl(0 0% 89.8%)` | `#26314a` · `hsl(222 32% 22%)` | decorativa |
| `--secondary` (azul da marca) | `hsl(221 83% 53%)` | `#4b84f7` · `hsl(220 91% 63%)` | 5,3 |
| `--secondary-foreground` | quase branco | `#ffffff` (contraste ~3,6 sobre o azul) | 5,3 sobre o azul |
| `--destructive` | `hsl(0 84% 60%)` | `#ff7a7a` · `hsl(0 100% 74%)` | 7,4 |
| hover / seleção | `zinc-100` | `surface-muted` `#202024` | — |

Diferença importante em relação ao `.dark` atual: **a marca continua azul** (hoje o `.dark` troca por laranja).

#### 2.5.3 Cores dos blocos da cifra (versão escura proposta)
O protótipo cobre intro, verso, refrão e a nota âmbar (interlúdio). Os demais seguem a mesma receita: **texto = tom 300 da paleta,
fundo = mistura escura do matiz (~12% de luminosidade), borda = ~30%, círculo = tom 400**. Valores propostos:

| Tipo | Matiz | Fundo | Borda | Texto | Círculo | Contraste texto/fundo |
|---|---|---|---|---|---|---|
| INTRO | lime | `#1c2a14` | `#46682a` | `#bef264` | `#a3e635` | 11,6 |
| VERSE | cyan | `#0f2a31` | `#1f6d7d` | `#67e8f9` | `#22d3ee` | 10,4 |
| PRECHORUS | orange | `#31200f` | `#7c4a1d` | `#fdba74` | `#fb923c` | 9,3 |
| CHORUS | rose | `#321a20` | `#7f3040` | `#fda4af` | `#fb7185` | 8,5 |
| BRIDGE | violet | `#211a38` | `#5b46a3` | `#c4b5fd` | `#a78bfa` | 9,0 |
| INTERLUDE | amber | `#30280f` | `#7a6420` | `#fcd34d` | `#fbbf24` | 10,1 |
| SOLO | fuchsia | `#2e1534` | `#8a3a94` | `#f0abfc` | `#e879f9` | 9,4 |
| ENDING | **green** (hoje é lime) | `#10291a` | `#2c6e43` | `#86efac` | `#4ade80` | 11,0 |
| BLOCK | neutro | `#1c1c20` | `#3f3f46` | `#d4d4d8` | `#a1a1aa` | 11,3 |
| TEXT | neutro | `#18181b` | `#34343a` | `#a1a1aa` | `#71717a` | 6,8 |

Contrastes de texto calculados pela fórmula do WCAG (todos acima de 4,5).

**Decisão (13/11/2026): o Final passa de lime para green**, nos dois temas. Introdução e Final eram ambos lime e quase
indistinguíveis (diferença perceptual ΔE de 19,9 no claro e 9,6 no escuro; abaixo de ~20 confunde). Com green, a menor
distância do Final a qualquer outro tipo é 37,6 (claro) e 41,0 (escuro). Valores do Final:

| Tema | Círculo | Fundo | Borda | Texto |
|---|---|---|---|---|
| Claro (a aplicar em `unit-colors.ts`) | `green-500` | `green-50` | `green-200` | `green-700` |
| Escuro | `#4ade80` | `#10291a` | `#2c6e43` | `#86efac` |

Os demais itens do tipo acompanham (comentário `green-700`, selo `green-200`/`green-700`, alça `green-100`/`green-200`, anel `green-500`).
A cor não é o único sinal: o bloco mostra o nome ("Final", "Introdução") e a sigla no mapa da música.

#### 2.5.4 Plano (etapas)
1. **Documento e página no estado real** (esta etapa).
2. **Completar os tokens** e mapear os valores soltos, sem mudar o claro:
   - criar `--surface-subtle` (os `zinc-50` de faixas e cabeçalhos), `--surface-hover`, `--border-strong` (trilho), estados
     (`--success`, `--warning`, `--info`, cada um com `-foreground`, `-subtle` e `-border`), e os `--block-*` por tipo;
   - mapa: `zinc-50` → `surface-subtle`; `zinc-100/200` → `muted`/`border`; `zinc-300` → `border-strong`; `zinc-400/500` →
     `muted-foreground`; `zinc-700/900` → `foreground`; `bg-white` → `background`/`card`; `text-white` sobre cor → `*-foreground`.
3. **Modo escuro:** reescrever `.dark` com a paleta de 2.5.2 (Final em green, ver 2.5.3), provedor de tema próprio (sistema por
   padrão; `light`/`dark` manual em `localStorage`, com script inline no `<head>` para evitar o "flash"), `color-scheme`, trocar o
   `bg-white` do `body`, e o alternador (6.5).
4. **Migração por área** (editor de cifra e blocos, barra de mídia, liturgia, Palco), conferindo claro e escuro em 390 / 768 / 1280.

#### 2.5.5 Alternador de tema (decidido em 13/11/2026; movido para Conta e Mais em 02/12/2026)
`ThemeOptions` (`components/common/Theme/`) segue o padrão de seletor segmentado (`ToggleGroup` de escolha única) com o rótulo "Tema" em cima (`text-xs text-muted-foreground`, como em Modo e Densidade), com três opções: **Sistema** (padrão), **Claro** e **Escuro**. Não há mais botão de tema solto na barra: ele mora dentro do menu **Conta** (quem entrou) e do **Mais** (visitante).
- **Barras (celular e lateral):** sem login = Músicas · Entrar · Mais; comum, Louvor e Mídia = Liturgias · Músicas · Conta; Admin = Liturgias · Músicas · Admin · Conta. No celular o menu abre numa gaveta de baixo; na lateral, num balão ao lado (`MenuShell`).
- **Notificações** (item da barra, antes de Admin; dez/2026): central única em `/notifications`, para quem conversa nas liturgias (Louvor, Mídia, Admin) ou é Admin. Número azul (`bg-secondary`, como as conversas) sobre o sino: conversas de que a pessoa participa com resposta nova + notificações do Admin não lidas. Página: seção "Conversas" (linhas como as da central da liturgia, com a liturgia e a data no detalhe) e, separada, "Administração" (novos cadastros).
- **Conta** (`NavBar/AccountMenu.tsx`): identidade, Meu perfil, Enviar feedback, Tema, Simular perfis (só Admin real; uma linha recolhida que abre as caixas e o Aplicar, com o botão de voltar ao perfil real ao lado do Aplicar enquanto simula) e Sair. Anel amarelo no avatar quando simulando. As notificações do Admin saíram daqui (dez/2026) e foram para o item Notificações. **Desenho do painel:** sem padding externo, com linhas de ponta a ponta só em volta da faixa (sem linhas entre as seções do meio); identidade (no topo, com respiro de 20px) e Sair no fundo branco, e as seções do meio (links, Tema) numa faixa `surface-subtle` (`MENU_BAND_CLASS`), com o texto sempre a 20px da borda. **Mais** (`GuestMenu`): Feedback e Tema. O sino de notificações foi removido.
- **Telas sem barra no celular** (detalhe e edição): seguem o tema do sistema; a escolha manual vale em todas as telas porque fica guardada no aparelho.
- **Modo Palco:** segue o tema geral escolhido; não tem opção própria.
- Descartados: alternador no cabeçalho (disputa a área de ações do título) e na tela de Feedback (pouco descobrível).
- A barra inferior e a lateral já usam tokens (`bg-background/80`, `bg-surface-subtle`).

Fora do escopo da tokenização: cores que são **dado** (cor de categoria e de capa, `lib/cover-theme.ts`, `readableTint`).

### 2.6 Movimento

Intensidade média: percebe-se, sem chamar atenção. **No Palco o movimento serve para a pessoa não se perder:** a ação responde na hora e a animação só acompanha; nada se move sozinho sobre a cifra enquanto ela rola; o que tem posição fixa não anda. Quem desligou animações no aparelho vê a troca direta.

| Nome | Duração | Onde |
|---|---|---|
| Toque (`--motion-press`) | 100ms, escala 0,94 | todo `Button` |
| Surgir (`--motion-appear`, `animate-motion-appear`) | 200ms, leve mola | − e + do Palco (saem de dentro do play), velocidade, avisos |
| Trocar (`--motion-swap`, `animate-motion-swap`) | 180ms | conteúdo da pílula central (play, pausa, relógio, `n/N`) |
| Deslizar (`--motion-slide`) | 200ms, leve mola | `Tabs`, `ToggleGroup` de escolha única, `Switch`, anel do bloco no `SongMap`, recolher bloco (só o conteúdo; o título fica parado) |

Curvas: `ease-motion-spring` e `ease-motion-out`. O indicador que desliza é `components/ui/sliding-indicator.tsx`. Quando a escolha redesenha muita coisa (vista e modo do Palco), usar `useAfterSlide`: o conteúdo muda quando o indicador chega. Ainda não aplicados: Atravessar (rolagem ↔ visão geral, entrada no Palco) e o botão Salvar.

## 3. Componentes

### 3.1 Ações

#### Botões
`variant`: `default` (preto, `primary`), `secondary` (**ação principal, azul**), `outline`, `soft` (chips e seletores do sistema, fundo `muted/[.22]`), `ghost`, `destructive`, `link`. Alturas: `default` h-9, `sm` h-8, `lg` h-10. Flutuantes: variantes `floating` e `floating-subtle`, tamanhos `float`, `float-label`, `float-sm` e `pill` (ver "Botões flutuantes").
Todo elemento clicável mostra o cursor de mão (regra global em `globals.css`). Botão dentro de `<form>` leva `type="button"`.

#### Escolher uma opção (30/11/2026)
Um desenho só: **trilho cinza (`bg-muted/50`, 3px de folga) com pílula branca** na opção marcada. Vale para `Tabs` (trocar de vista) e para o seletor segmentado (`ToggleGroup` de escolha única e o seletor de tom, classes em `components/ui/segmented.ts`). Sem laranja (`--accent` é destaque raro) nem preto para marcar. Opção só com ícone ou um símbolo é quadrada (largura mínima igual à altura). Os três deslizam. No hover, o fundo da opção entra esmaecendo (`SEGMENT_HOVER`).

#### Botões flutuantes (30/11/2026)
| `size` | Medida | Uso |
|---|---|---|
| `float` | círculo de 48px | ação só com ícone (`+` das listas no celular, − e +, configurações) |
| `float-label` | pílula de 48px com texto | ação com nome ("Modo Palco", "Novo modelo", "Toque para continuar") |
| `float-sm` | círculo de 44px | voltar ao topo, sempre com `floating-subtle` |
| `pill` | 112×48 | só o play |

- Em telas baixas (até 500px de altura): `float` e `float-label` com 44px, `pill` com 96×44. A sombra vem no tamanho (`shadow-lg`) ou na variante `floating-subtle` (`shadow-md`); não repetir na tela.
- Cor: `secondary` para a ação principal; **`floating`** (superfície, borda, realce neutro) para o resto. **`floating-subtle`** é a superfície semitransparente da barra de navegação (`bg-background/80`, `backdrop-blur-lg`, borda `border/50`), para apoio que não deve competir com o conteúdo. Não usar `outline` em flutuante: o realce dele é laranja.
- **Posição:** embaixo à direita, criar algo novo (`FloatingAddLink`); embaixo no centro, entrar num modo ou controlá-lo; embaixo à esquerda, voltar ao topo (`ScrollToTopButton`, à direita da barra lateral via `--content-left`; no seletor de músicas, no canto da lista). A distância do rodapé vem só de `floatingBottom()` (`components/common/floatingBottom.ts`), que considera a barra de navegação do celular (`bottomNav: false` nas telas sem ela) e a barra de mídia.
- Não são flutuantes de ação: barra de navegação, barra de mídia, índice de letras e avisos ("A tela pode apagar").

#### Pílulas de filtro e escolha: `TogglePill` (02/12/2026)
`components/ui/toggle-pill.tsx`. Opção com **marca por opção**, para filtros de seleção múltipla (e escolha com cor). Desenho dos seletores da barra de filtros (`soft` `sm`: h-8, `muted/[.22]`, 14px 500), com cantos `rounded-md` (mais quadrada que a pílula redonda). Marcada: com `color`, fundo e anel internos num tom da cor (`color-mix`) e bolinha da cor à esquerda; sem `color`, `secondary/10` com texto `secondary`. Nunca laranja nem preto. `aria-pressed` (múltipla) ou `role="radio"` (única). Só uma opção entre poucas e sem cor: `ToggleGroup` segmentado.

#### Caixa de marcar: `CheckButton` (02/12/2026)
`components/ui/check-button.tsx` (`role="checkbox"`, `aria-checked`). Para marcar "feito" em linha ou cartão. **Comportamento de checkbox** (convenção dos guias de Adobe Spectrum, SAP Fiori, Toyota e GNOME): desmarcada é uma **caixa vazia com borda visível** (não some no fundo; no hover o fundo clareia); marcada é **preenchida** com o ✓ dentro; foco por teclado com anel; desabilitada perde opacidade (só para leitura); os estados nunca dependem só da cor (o ✓ marca o estado); o texto ao lado é o rótulo e clicar nele também alterna. **Tamanho `sm`** (linhas de texto de 14px, como as tarefas da Mídia): caixa de **16px**, cantos de 4px, ✓ de 12px, alvo de toque de 32px numa área invisível em volta (`before:-inset-2`), sem ocupar espaço. **Medidas (`md`, padrão):** alvo de toque de 32px; caixa de **22px** com borda de 1px e cantos de 5px: é a altura de uma etiqueta de 24px (`h-6`, como a de tipo do bloco da cifra) menos a borda dela, para a caixa não passar do botão ao lado; ✓ de 14px, traço 3. **Cor:** com `color` (a do fundo em que está, ex.: função da mídia), a borda desmarcada é a cor a 60% sobre o fundo e a marcada é a cor cheia com ✓ branco; sem `color`, borda `foreground/40` e marcada em `secondary`. Sem cinza para o estado marcado, sem laranja nem preto. Espaço até a etiqueta ao lado: 8px. A página `/design-system` (Formulários) mostra os estados do `CheckButton` e do `TogglePill`.

### 3.2 Formulários e gavetas

#### Escolha de pessoas: `PeopleField`
Dirigente (várias pessoas) na gaveta da liturgia; o pregador, no item Sermão (uma pessoa, `max={1}`). O campo segue o `Input` do sistema (borda `input`, fundo, `shadow-xs`, foco com anel de 3px, erro em `destructive`, texto `text-base md:text-sm`) e tem duas alturas: `size="lg"` (44px, como os campos `h-11` da gaveta) e `default` (36px, como o `Input` padrão). Todos os formulários de dados da liturgia usam `lg`: **"Editar dados" da lista abre a mesma gaveta da edição do roteiro** (`ServicePlanDrawer`, `isNew={false}`), com título, data, hora e dirigente a 44px (`h-11`) e vão de 20px (`gap-5`) entre os campos. Pessoas escolhidas viram chips com iniciais/foto e botão de remover (pílula `h-8`, a mesma altura dos chips `soft` `sm`, fundo `secondary/10`; avatar de 30px encostado na borda; nome sem conta com borda tracejada; X com área de toque de 44px); o campo busca em `/api/people` (só id, nome e foto) e oferece "Adicionar "nome" (sem conta)" para convidado. A lista de sugestões é **inline**, sem Popover/portal, porque dentro de gaveta (vaul) os portais perdem os eventos. Enter adiciona sem enviar o formulário; Backspace no campo vazio remove o último.

**Gaveta de formulário (30/11/2026):** todo formulário em gaveta usa `components/common/ResponsiveModal`: sobe **de baixo**, em largura cheia, abaixo de 640px, e abre **pela direita** dali em diante. Não montar `Drawer` à parte. O corpo rola (`min-h-0 flex-1 overflow-y-auto`) e o `DrawerFooter` com a ação fica fixo. Campos um embaixo do outro, em largura cheia e com 44px (`h-11`), inclusive data e hora. Valem para liturgia e música. **Gavetas dos itens do roteiro** (`ServiceItemDrawer`) seguem a mesma regra (de baixo abaixo de 640px, pela direita dali em diante; música em tela cheia) e, de baixo, têm altura fixa `calc(100dvh - 1.5rem)`. **Altura da gaveta de baixo:** vai até `calc(100dvh - 1.5rem)` (`components/ui/drawer.tsx`): com o teclado aberto o vão acima da gaveta não encolhe, então um vão grande esconde os campos. Nos formulários dos itens (gaveta e painel) os campos ficam um embaixo do outro, em largura cheia; a duração é a exceção na largura (stepper compacto, alinhado à esquerda); no celular as áreas de texto param em 40% da tela. **Teclado na gaveta de item (05/12/2026):** na gaveta de baixo dos itens que não são música, a gaveta acompanha a área visível acima do teclado (`hooks/useKeyboardViewport`, pela `visualViewport`; o ajuste automático do vaul, `repositionInputs`, fica desligado ali porque errava a altura) e o campo em foco é rolado para a vista. Nada pega o foco ao abrir (o teclado só sobe com um toque). **Textos longos** (descrição, notas, texto da leitura) aparecem como prévia de até 4 linhas e, ao tocar, abrem a **tela de foco** (`ServicePlanEditor/compactDrawer.tsx`, `FocusTextField`): cobre a gaveta, título do campo e botão "Pronto" (44px) no topo e o texto ocupando toda a altura acima do teclado; Esc fecha só ela. O painel do desktop e a gaveta lateral seguem com o formulário completo.

### 3.3 Exibição

#### Seção: `Section`
`mt-[--space-section]`, h2 (`heading-lg`), descrição opcional (`mt-1`, caption), conteúdo com `mt-4`.

## 4. Padrões

### Cabeçalho de página: `PageTitleBlock`
Título (h1) com **ações na mesma linha**, à direita. A ação principal (`Button variant="secondary"`, ex.: "Nova música",
"Nova liturgia") aparece a partir do tablet; **no celular vale o botão flutuante** (`FloatingAddLink mobileOnly`).
Ação secundária (ex.: "Modelos") é `outline`, só o ícone no celular.
**Topo (dez/2026):** com voltar, padding de 20px em cima (como nas laterais), a linha de 36px e 20 / 32 até o título. Sem voltar, no celular o título fica a 32px do topo; do tablet em diante a linha do voltar é reservada mesmo vazia, para o h1 ficar sempre na mesma altura (88px). Do título ao conteúdo, 24px em todas as larguras.

### Lista em cartão (Músicas, histórico e próximas de Liturgias)
- Cartão: `overflow-clip rounded-xl border shadow-xs`; no celular vai de ponta a ponta (`max-sm:-mx-page max-sm:rounded-none max-sm:border-x-0`).
- Cabeçalho de colunas: `bg-zinc-50`, `py-3`, `text-sm font-medium text-muted-foreground`.
- Faixa de grupo (mês, ano, dirigente): `h-8`, `text-sm font-semibold uppercase text-secondary`, fundo `zinc-50` (histórico) ou `secondary/10` (próximas).
- Linha: `py-4`, divisor `divide-y`; recuo lateral `px-4 @[560px]:px-5 @[860px]:px-6`; vão entre colunas `gap-x-4 @[560px]:gap-x-5`.
- Passo de linha de 22px; título em 16px (18 a partir de 860px de largura do container).
- Colunas por **container query** (`@container`, 560/720/860px), não por largura da tela.
- No celular, textos longos **quebram em várias linhas** (sem reticências); no largo, `truncate` por coluna.

### Linha do tempo (lista de liturgias)
- Trilho de 2px: `secondary/40` nas próximas, `zinc-300` no histórico; começa no primeiro ponto (a faixa do primeiro mês não leva trilho).
- Pontos: **culto por vir = vazado** (`border-2 border-secondary`, `size-3`); **realizado = cheio** (`zinc-400`, `size-3`);
  o próximo culto tem ponto maior (`size-4`) com halo `secondary/20`.
- O trilho só aparece ordenando por data (e sem agrupar por dirigente).

### Barra de filtros
Sticky no topo (`sticky top-0 z-30 -mx-page px-page py-2`); no celular some ao descer e volta ao subir. Seletores à esquerda
(`Button variant="soft" size="sm"`, com o valor aplicado dentro e ✕), busca e ordenação à direita (segunda linha no celular).
Código compartilhado em `components/song/SongsFilterBar` (`useStickyBar`, `stickyBarClasses`).

### Admin (01/12/2026)
`/admin` é a **tela inicial**: o botão Admin da barra leva direto a ela, sem menu no meio, e ela é o menu das seções (`components/admin/AdminHub.tsx`, dados em `components/admin/adminSections.ts`). Grupos com título `text-xs font-semibold uppercase tracking-widest`, linhas de `min-h-16` com ícone numa caixa de 40px (`bg-secondary/10 text-secondary`), título, descrição cinza, selo `warning` quando há algo novo (pessoas novas em Pessoas) e seta. Toda página interna usa `PageTitleBlock` com `AdminBackLink` ("‹ Admin"; a de Holyrics só o mostra para quem é Admin: a Mídia também a usa). **No desktop (a partir de `lg`)** as seções ficam numa coluna de 232px ao lado da página (`AdminSubNav`, `sticky`, item ativo em `bg-secondary/10`, selo de pessoas novas), o "‹ Admin" some e `/admin` abre direto Pessoas. Estatísticas (`/admin/stats`) e o Design system (`/design-system`) estão fora do menu por enquanto. A seção de pessoas se chama **Pessoas** (não "Usuários") na página e na lista. Seção nova = uma entrada em `adminSections.ts`. As regras de "que tipo de tela é esta" (lista, edição, área do Admin) ficam em `lib/nav-routes.ts`.

## 5. Do app

Peças que só existem no domínio do louvor: liturgia, Mídia, cifra e Palco.

### Cabeçalho da liturgia (30/11/2026): consulta e edição
Mesma estrutura em `ServiceHeader` e `ServicePlanHeader`; o bloco de data e nomes é `ServiceMetaLines`.

- **Linha de cima** (36px): voltar à esquerda; ações à direita (`ghost` com realce neutro `bg-muted/30`, vão de 4px; a **caixa** do botão alinha na margem, sem margem negativa, então o ícone fica 8 a 10px para dentro, como nos botões com fundo). O **Layout** da aba Cifras, na linha das abas, é `soft`: Holyrics (só Mídia e Admin, culto da igreja; ponto laranja quando há música sem vínculo), Compartilhar e Editar. No celular só o ícone (quadrado de 36px); do tablet em diante, ícone e rótulo. Sem setas de culto anterior e próximo.
- **Título** inteiro (`heading-xl`: 28 / 32 / 40), quebrando em linhas.
- **Data, "Dirigido por" e "Sermão por"**: `caption` 14px (linha 20), 16px (linha 24) a partir do tablet; nomes em 500. Marca de 20px (calendário num círculo; fotos de quem dirige e prega), 8px até o texto. No celular (abaixo de 640px), **sempre uma por linha** (4px entre elas). Do tablet em diante, **numa linha só quando as três cabem** (16px entre elas), nunca 2 + 1 (`useFitsOneLine`). Sem a informação, ela não aparece.
- **Espaços:** topo 20; ações → título 20 / 32 (dez/2026: o título pedia mais ar; vale para todo cabeçalho com a linha do voltar: `PageTitleBlock`, `PageHeader`, `ServiceHeader`, `ServicePlanHeader`); título → data 12 (o bloco de três linhas pede mais ar que o subtítulo das listas, que usa 4 / 8); depois do bloco, `--space-title-bottom` (24); abas → primeira seção 24.
- **Rascunho:** faixa de aviso (`warning-subtle`, borda `warning-border`, texto `warning-text`), uma linha (cadeado, "Rascunho · não publicado", Publicar `sm`), `py-2 pl-3 pr-2`.
- **Edição:** fundo `bg-muted/30`, "Editando roteiro" no lugar do voltar (sair é o Cancelar do rodapé), botão **Editar dados**, selo "Rascunho" (12px) e progresso. Ao rolar a lista encolhe para uma linha de 56px (título em `heading-md` 16 / 17 / 18, "n de n" e o lápis); só quando a rolagem que sobra é maior que a altura liberada.
- **Apagar liturgia** fica no fim da gaveta "Editar dados", com confirmação.

### Quem conduz na lista, na view e no editor da liturgia
Na linha da liturgia (`ServiceRow`), no cabeçalho da view (`ServiceHeader`) e no cabeçalho do editor de roteiro (`ServicePlanHeader`), via `components/service/LeaderAvatars`, o dirigente aparece com a foto da conta ao lado do nome, **sem chip**: avatar de 20px (`size-5`), cabe nos 22px da linha e fica na escala dos ícones de 14px; sem foto, iniciais em `secondary/15`. Com mais de uma pessoa, as fotos se sobrepõem (até 3, a primeira por cima; a de baixo é recortada com 2px de folga por máscara, sem anel colorido: o anel dependia da cor do fundo e era cortado pelo `overflow-hidden` do cabeçalho do editor) e o nome é o texto junto ("Hugo, Ana e Caio"). Sem ícone de microfone (nem na lista, nem no cabeçalho da liturgia): só a foto e o nome. Culto antigo, sem a lista de pessoas, mostra só o nome.

### Itens da liturgia (editor e leitura)
Tipos e ícones em `components/service/ServicePlanEditor/unitConfig.ts`; cores nos tokens `--unit-*` de `app/globals.css` (05/12/2026). **Paleta em OKLCH, por família:** todos com a mesma claridade e saturação, só o tom muda, e tipos parecidos ficam vizinhos no círculo. Claro: claridade 56,5% e saturação 0,19; Avisos, Música, Fala e Leitura, que nessa claridade não alcançam a saturação na tela, sobem para 60–64% (contraste ≥ 3,5:1 sobre branco). Escuro: 76,5% e 0,14 (contraste ≥ 8:1 sobre #111113). **Exceção de propósito: Fala** fica bem mais escura (46% e 0,079 no claro, 68% e 0,10 no escuro): na claridade comum o verde-azulado se confundia com a Música e a Leitura vizinhas; escura, fica a 12+ de todos.

| Tipo | Ícone | Tom | Família |
|---|---|---|---|
| Vídeo | `RectangleHorizontalPlay` | 27 (vermelho) | Artes |
| Avisos | `Bell` | 75 (âmbar) | Comunicação |
| Música | `Music` | 130 (verde-amarelado) | Louvor |
| Fala | `Mic2` | 195 (verde-azulado **escuro**: 46% no claro, 68% no escuro) | Voz |
| Leitura | `BookOpen` | 235 (azul) | Palavra |
| Sermão | `BookBookmark` | 272 (anil) | Palavra |
| Oração | `HandsFolded` | 308 (roxo) | Oração |
| Encenação | `Drama` | 345 (magenta) | Artes |
| Outro | `CircleEllipsis` | cinza-azulado, sem tom | — |

Tipo novo entra numa faixa livre do círculo, perto da sua família, com a mesma claridade e saturação. **O Admin pode mudar o tom, o nome e a ordem** (Admin → Tipos de item): escolhe só o tom num trilho de 0° a 360°; claro e escuro são calculados por esta mesma regra (`lib/item-type-colors.ts`), então o contraste nunca fica abaixo de 3,5:1 no claro e 6:1 no escuro. Fala segue a versão escura; Outro segue neutro, sem escolha de cor. A tabela acima é o padrão. **Seletor "Adicionar item"** (`ItemTypePicker`): grade de 3 colunas (ícone de 24px na cor do tipo, nome embaixo), na ordem do perfil, que junta famílias por linha (Música, Fala, Oração / Leitura, Sermão, Avisos / Vídeo, Encenação, Outro). A partir de 640px abre como menu preso ao botão (células de 96×72px, setas do teclado percorrem os tipos); no celular, gaveta de baixo com botões de 80px de altura. Nada de lista com rolagem. **Nome do tipo na lista** (Roteiro, leitura e edição, e aba Mídia): do `lg` em diante (desktop e tablet na horizontal), ao lado do ícone vem o nome do tipo, na cor dele (`UnitTypeLabel`, 14px semibold), a metade do vão normal do ícone (`TYPE_LABEL_PULL`: 5px na leitura e na Mídia, 6px nos cartões da edição), numa coluna com a largura do nome mais longo **entre os tipos presentes no plano** mais 13px de vão até o título (`TypeColumnProvider` envolve a lista inteira; cada célula empilha, invisíveis, os nomes presentes), para o título de todos os itens começar na mesma linha vertical: só nomes curtos, coluna estreita; com "Encenação", mais larga; "Término previsto" leva o mesmo vão. No celular e no tablet em pé, só o ícone. **Sublinha da lista:** quem faz (Fala, Oração, Encenação, **Música** e **Leitura**; na Leitura, `versão · quem faz`, e o formulário segue a mesma ordem), pregador e referência no Sermão. Na música, arranjo e tom **não** aparecem na lista nem na Mídia (`summary.musical`): só no Modo Palco, onde quem lê é quem toca, e na gaveta da música. A cor do Vídeo é o mesmo vermelho do `destructive`: usar só no ícone, nunca em fundo ou borda. Na lista de liturgias, o pregador usa o ícone do Sermão. Vídeo e Encenação são **só da liturgia da igreja** (`lib/service-profile.ts`). O **link ou arquivo do vídeo** (`ItemLink`) aparece abaixo do título, com ícone de link (endereço) ou clipe (nome de arquivo): na aba Mídia o endereço abre em outra aba, em `secondary`; no Roteiro é texto em `muted-foreground` (a linha é um botão). Na música: título
próprio e comentário só naquela liturgia (`metadata.title` e `metadata.comment`); o comentário aparece abaixo do tom, como os sub-itens.

**Leitura:** linha do tempo sem cartões (`UnitRowContent`), descrição inteira.

**Edição** (editor de culto e de modelo, 01/12/2026): cada item é um cartão (`rounded-lg border`, vão de 8px, margem interna 12px).
- Colunas: alça 36px (altura toda, é a única área que arrasta; o desenho fica no topo, alinhado ao ícone do tipo) | horário 48px | ícone 36px | texto. **Fontes iguais às da leitura** (horário, **nome do tipo** e título `font-display` 16/22 semibold, na mesma linha de base; o nome do tipo na cor dele; duração, subtítulo e descrição 14/20); só a descrição é limitada a 2 linhas.
- **Pendente:** cartão `bg-warning-subtle border-warning-border` e o que falta em `warning-text` 12px, peso normal, com ícone de alerta. Sem ponto sobre o ícone. Item sem título mostra a chamada ("Adicione uma fala") no lugar dele, **na mesma fonte do título**, em cinza.
- **Remover:** lixeira no canto do cartão, alinhada ao ícone; sempre visível no toque, ao passar por cima com mouse. **Inserir no meio:** só com mouse ("Adicionar item" no vão); no toque, adiciona no fim e arrasta.
- **Fundo:** área da lista e do painel em `bg-muted/10`, gradação do `bg-muted/30` do cabeçalho; cartões, botões tracejados e a **barra de salvar** (sempre) em `bg-background`. Ícones soltos sobre o cinza não têm fundo próprio.
- **Seção:** bloco de ponta a ponta (`-mx-page px-page py-6`), fechado por uma divisória (`border-muted/50`) em toda a largura; arrasta pela alça, com os itens junto. Alça na mesma coluna das alças, nome como na leitura (12px semibold maiúsculo, cinza), total e pendências abaixo, menu ⋯ (editar, mover, apagar quando vazia). "Adicionar item" tracejado na largura dos cartões.
- **Rodapé no celular** (com "Salvar rascunho" e "Publicar"): "Cancelar" sem borda, à esquerda.

**Reordenar arrastando** (itens, seções e avisos): `hooks/usePointerSort`, só pela alça (`touch-none select-none`), com mouse ou dedo. O item acompanha o ponteiro (sombra e contorno `secondary`), uma linha azul marca onde vai cair, a lista rola perto das bordas e Escape cancela. As setas do teclado na alça continuam valendo. Não usar o arrastar nativo do HTML (não responde a toque).

### Camada de Mídia (02/12/2026)

**Vocabulário:** na tela, cada coisa que a Mídia tem a fazer num item ou aviso é uma **ação** (botão "+ Ação", gaveta "Nova ação"/"Editar ação", "ações da Mídia" nos avisos do Roteiro); uma ação tem **o que fazer (texto) e, se for o caso, um arquivo** (só o nome; os dois podem estar juntos, e basta um deles). No código a lista segue como `entries`. Aba **Mídia** do culto, **a última** (`components/service/ServiceMediaView`): notas e arquivos da equipe de mídia por item do roteiro. **Item**: a mesma linha do tempo do Roteiro (horário e duração, ícone com o fio vertical, título); abaixo do título vem **quem faz, como o dirigente preencheu no Roteiro** (subtítulo em `muted-foreground`, mesma fonte da leitura do Roteiro; **sem a descrição**) e, na mesma coluna do texto, (alinhados ao **título**, não ao ícone), os cartões em toda a largura e, depois deles, **botão "+ Ação"** (`outline` `sm`; `aria-label` "Nova ação no aviso 2"), que abre a gaveta. **Cartão** (`MediaEntryCard`): tudo centralizado na vertical; **`CheckButton` no começo** (`components/ui/check-button.tsx`, comportamento de checkbox: desmarcada é uma caixa branca de 22px (a altura da etiqueta de 24px menos a borda de 1px dela, sem passar do botão), com borda de 1px com borda visível na cor da função que escurece no hover; marcada fica **preenchida** na cor da função com ✓ branco; foco com anel; desabilitada, para quem só lê, perde opacidade; clicar no texto também marca; a 8px da etiqueta); o **texto** em `caption` e, quando há arquivo, uma **etiqueta de arquivo** ao lado dele (borda `border`, 12px, ícone de 14px na cor da função, legível nos dois temas; o ícone muda pela extensão: imagem, slides, vídeo, áudio, `FileText` para o resto; só visual, `entryIcon.ts`); formulário com os campos "O que fazer" e "Arquivo (opcional)"; **etiqueta da função no desenho do `TypeSelector` do bloco da cifra** (bolinha da cor, nome, seta; quem edita troca a função por ela); as **fotos de quem está na equipe do dia naquela função** (`LeaderAvatars`, até 3 sobrepostas) ficam entre a etiqueta e o texto, sem rótulo; texto a 12px da etiqueta, em `caption` (14px). Fundo e borda são um tom leve da cor da função (`color-mix` 12% e 30%), **sem borda lateral**. Em `sm`+ fica numa linha só. **Cor da função** é um hex qualquer (paleta de 6 só como sugestão em `lib/media-palette.ts`); não reutilizar `unit-*` (são semânticos de tipo de item). **Bolinhas de cor** (funções com "usa cores"): 16 cores de iluminação com nome (`MEDIA_LIGHT_COLORS`, do vermelho ao rosa e os brancos no fim) e **meia/meia** (duas cores divididas na vertical, `ColorDot`). Ficam **por tarefa**: na gaveta, o botão de cores da tarefa abre o seletor **dentro da própria gaveta** (`ColorPicker`, sem balão em portal): em cima as escolhidas (tocar remove), embaixo a grade de 16: as 15 cores com nome, na ordem do círculo e, no fim, Branco quente, **Branco e Preto** (as últimas antes da outra cor; o Preto entrou no lugar do Azul-céu; o Âmbar e o Azul-céu saíram da escolha, mas seguem aparecendo onde já foram usados; cor muito escura, como o Preto, ganha borda `foreground/70` no tema escuro, para não sumir no fundo) e, por último, a **outra cor**, uma bolinha com degradê de todas as cores e **borda pontilhada**, que abre o seletor de cor do aparelho (cor livre `#rrggbb`, que aparece como "Cor #3366FF"); seleção múltipla com anel `foreground`, nunca laranja; e o botão "Meia/meia" (duas cores seguidas, a outra cor vale). 12px no cartão. **Um cartão por função em cada item**, os cartões **lado a lado** na ordem em que a equipe os arrumou (cartão novo entra no fim), numa **grade de colunas de largura igual** medida pela área dos cartões (consulta de contêiner): 1 coluna abaixo de 480px, 2 a partir de 480, 3 a partir de 720 e **no máximo 4** a partir de 960px. A mesma grade em todos os itens, então os cartões ficam alinhados de um item para o outro; um item com uma função só ocupa a primeira coluna. No cabeçalho do cartão: as **fotos da equipe do dia** e, depois delas, o **nome da função, sem caixa e sem bolinha**, na fonte das tarefas (14/20, semibold) (só informativo, sem menu: trocar a função fica na gaveta de Editar), e as ações (lápis e ⋮). **Sem contagem** de tarefas feitas: a cor do cartão já diz a função e o ✓ de cada tarefa mostra o progresso. **Remover não pergunta**: o cartão some e um aviso traz **Desfazer** por 8s, que o devolve no mesmo lugar (se o item ganhou um cartão da mesma função nesse meio-tempo, as tarefas voltam para ele). Na gaveta, ao trocar a função, avisos em `warning-subtle` só quando se aplicam: "Este item já tem um cartão de X: as tarefas vão para ele." e "X não usa cores: as cores das tarefas saem ao salvar." Embaixo, as **tarefas**, cada uma com o seu ✓, cores e **arquivo** (etiqueta com o ícone do tipo). **Medidas do cartão.** Preenchimento do cartão: **6px**, igual na vertical e nas laterais. Por fora, 8px: espaço entre os cartões e até o "+ Ação". Por dentro, 4px: preenchimento da linha da tarefa (toda a volta, que é também o recuo do hover), recuo lateral do cabeçalho e cabeçalho → primeira tarefa; entre as tarefas, nenhum gap (as linhas já somam 8px entre os textos). Entre elementos lado a lado (caixa → texto, etiqueta → fotos → progresso), 8px. Texto, caixa e nome da função ficam a 10px da borda, em cima e nas laterais (6 do cartão + 4 do cabeçalho e das linhas). **Linha da tarefa:** caixa `CheckButton size="sm"` (16px) alinhada à primeira linha do texto (14/20); as **bolinhas de cor funcionam como marcador**: ficam na altura da primeira linha, depois da caixa, e o texto quebra alinhado a si mesmo, sem descer para baixo delas; cantos de 6px; hover com fundo `foreground` a 4,5%, só para quem edita e só com mouse. "+ Ação" numa função que o item já tem acrescenta tarefas ao cartão dela; a gaveta sugere a primeira função que o item ainda não tem. Na gaveta, cada tarefa: alça para reordenar, texto (Enter cria a próxima), clipe (abre o campo do arquivo) e cores. **Reordenar as tarefas no cartão**: a linha inteira arrasta, sem alça (`usePointerSort` com `wholeItem`): com mouse depois de 4px, no toque **segurando** ~350ms (antes disso é rolar a página); a caixa não começa arrasto. Alternativa: Alt+↑/↓ com a tarefa em foco. **Reordenar os cartões**: o cartão arrasta pelo cabeçalho e pelas bordas, sem alça (`usePointerSort` com `wholeItem` e `grid`: acompanha o ponteiro nos dois eixos e uma barra vertical azul marca onde cai); no toque, segurando; tocar numa tarefa arrasta a tarefa, não o cartão. Alternativas: "Mover para antes/depois" no ⋮ e Alt+setas com o cartão em foco. Com filtro de função, move entre os visíveis e os escondidos ficam no lugar. **Filtro por função**: `TogglePill` de seleção múltipla em linha única (rola de lado no celular); esconde só as notas das outras funções, **a programação continua inteira**. Botão **Layout** na aba Mídia (antes do Equipe; `soft`, ícone `LayoutPanelTop`, o mesmo do Layout das Cifras, e rótulo a partir de 640px): balão "Layout da Mídia" (288px) no computador e gaveta no celular, com opções soltas guardadas no aparelho (`midia-layout:v1`, `mediaLayout.ts`), só desta aba: **Roteiro** (Nomes dos tipos, só a partir de 1024px; Horário e duração; Quem faz), **Tarefas** (Caixas de seleção: desligada, some a caixa, a feita não fica riscada e o texto não marca) e **Cartões** (seletor segmentado Automático × Uma coluna, não aparece no celular); "Restaurar padrão" quando algo mudou, e um ponto `secondary` de 8px no botão avisa que o layout difere do padrão. **Colunas da linha do tempo** (`TimelineRail`, iguais no pré-culto, no roteiro e no pós-culto): horário em 48px (opcional); ícone de 20px numa faixa de 28px que começa 7px abaixo do topo (centro na mesma altura da linha de 22px do título), no meio de uma coluna de 40px com horário e, sem horário, encostado na margem (alinhado aos divisores das seções) com 10px até o texto; nome do tipo puxado 5px. Botão pequeno na linha do título (Editar do pré-culto e dos Avisos) tem margem negativa de 3px em cima e embaixo, para não empurrar o título. Botão ao lado das abas na aba Mídia: **Equipe** (`soft`, tamanho padrão h-9; a gaveta tem no rodapé o atalho "Funções e cores", com engrenagem e seta, que leva a `/midia/configuracoes?from=<liturgia>` e volta para a liturgia de origem); o Equipe mostra as **fotos de quem está escalado** (até 3, sobrepostas) **no lugar do ícone, à esquerda do rótulo**; no celular ficam só as fotos; sem escala, o ícone de pessoas (36px, só o ícone no celular, abaixo de `sm`). **Abas do culto** (Roteiro, Cifras, Mídia): no celular sem ícones e com `px-3` (do `sm` em diante, ícone, `px-4` e `min-w-24`). **Ações do cartão**: a partir de `sm`, o lápis (Editar, `ghost` de ícone) na própria tira; sempre, o menu ⋮ ("Mais ações de Função") com **Copiar tarefas**, Mover para antes/depois, Editar (só no celular) e **Remover** (vermelho, no fim, separado). **Copiar e colar**: copiar guarda as tarefas do cartão (vale enquanto a liturgia está aberta); na gaveta de uma **ação nova**, o botão `outline` pequeno "Colar N tarefas de Função · item" (no topo, some depois de usado) preenche a função e as tarefas (ids novos, sem ✓, sem repetir as que já estão na gaveta) para ajustar antes de salvar. **Sugestões ao digitar** (`taskSuggestions`, `lib/media-tasks.ts`): no campo da tarefa, uma lista logo abaixo dele, dentro da gaveta (sem portal; borda `border`, linhas de 14px com "Função · item" e o arquivo em 12px `muted-foreground`, cores à direita, marcada em `muted/40`), com as tarefas já escritas nesta liturgia: campo vazio e com foco, as da função escolhida; a partir de 2 letras, as que contêm o texto (sem acento e maiúscula), primeiro as da função; no máximo 5, sem repetidas. Escolher preenche texto, cores e arquivo; setas e Enter escolhem, Esc fecha só a lista (não a gaveta); campo já preenchido só sugere depois de digitar; a caixa de marcar e o menu se alinham **ao topo, pela etiqueta** (24px), e não ao centro do cartão. **No celular (abaixo de 640px)**, só na aba Mídia: as colunas de horário e do ícone com o fio somem, para as ações ganharem a largura toda; o cabeçalho do item tem três níveis: **horário** (`10:30 · 2 min`, 12px, `muted-foreground`, 4px acima do título), **ícone + título** (ícone de 16px na cor do tipo, pendurado à esquerda; título 16px semibold) e **complemento** (quem faz, link: 14px `muted-foreground`, alinhado ao título, 24px para dentro). Os cartões vêm 12px abaixo do cabeçalho; entre os cartões e até o "+ Ação", 8px. Entre um item e outro da mesma seção, uma linha (`border`), com 12px de cada lado (não antes do primeiro, logo abaixo do divisor da seção). Vale para os itens e para o pré e o pós-culto. **Distância das abas ao primeiro elemento:** 32px, a mesma que vai das abas ao título da primeira seção no Roteiro e nas Cifras (`pb-4` das abas + `pt-2` do `Main` + 8px do cabeçalho de seção, que tem 32px com o texto centralizado); na Mídia, o `pt-2` fica na linha de filtros. **Avisos**: o item Avisos lista cada aviso do Roteiro (número em `muted-foreground`, ✓ verde quando todas as notas dele estão feitas), numa coluna **sem fio**, alinhada ao título do item (no celular, 24px para dentro, como o título; o ícone fica pendurado); cada aviso tem os cartões embaixo e, depois deles, o botão "+ Ação" `outline` pequeno, igual ao do item; "Editar avisos" (`ghost` pequeno com lápis) ao lado do título abre a gaveta com o formulário do Roteiro. **Comentários na tarefa**: no fim da linha de cada tarefa (`TaskComments`). Com comentários, um **marcador** sempre visível: pílula de 20px cuja **cor mostra o estado da conversa**: **preta** (`foreground`, com o número em `background`: no tema escuro inverte) no normal, **azul** (`secondary`) quando há resposta nova numa conversa de que a pessoa participa, e **vazada** (anel `border-strong`, texto `muted-foreground`, ✓ no lugar do balão) quando resolvida; (texto de 11px, balão `MessageCircle` de 12px) com o número, alvo de toque de 32px. Sem comentários, um botão de balão com `+` (`MessageCirclePlus`) de 24px (ícone de 14px, alvo de toque de 32px) que **aparece ao passar o mouse na tarefa** (sempre visível em tela de toque, `@media(hover:none)`). A conversa abre num **balão preso à linha inteira da tarefa** (`Popover` ancorado no `[data-media-task]`, 352px, abre embaixo do texto todo, alinhado à direita, sem cobri-lo) a partir de 640px, e na **gaveta de baixo** no celular. **Cabeçalho do balão** (44px): bolinha da função e o **nome da função** (14px, 500); **o texto da tarefa não se repete**, porque ela está logo acima (na gaveta do celular, onde a tarefa some, o título continua "Função · tarefa"). À direita, ícones de 28px com dica, `muted-foreground` e realce `muted/30`: **Resolver** (círculo com ✓; resolvida, fica preenchido em `success-text` e tocar reabre), **Abrir na central** (`PanelRight`, só no computador, só com comentários; fecha o balão e leva a conversa ao painel) e **Fechar**. O balão **sempre abre o balão**, também com a central aberta; abrir um balão com o painel numa conversa faz o painel voltar para a lista. **Resolvida**: faixa fina embaixo do cabeçalho (`success-subtle`, borda `success-border`, texto `success-text` 12px): "✓ Resolvida por Ana, hoje, 10:20" e **Reabrir** sublinhado. **Comentários**: foto de 24px (iniciais se não houver), nome (14px semibold) e hora (12px, "hoje, 21:10", "ontem, 21:32", "12/11, 19:05", e "· editado") na linha da foto; texto em 14/20 alinhado ao nome. Comentários seguidos da mesma pessoa em até 5 minutos **se agrupam** sem repetir foto e nome (4px entre eles; 16px entre grupos; `continuesPrevious`). **Editar e Apagar ficam no menu ⋯** de cada comentário (24px no canto, aparece ao passar o mouse ou com foco; sempre visível no toque), só para quem pode; editar troca o texto por um campo (Enter salva, Esc cancela); apagar pede confirmação numa faixa `danger-subtle` na própria linha. **Campo**: moldura única (`input`, anel de foco no conjunto) com o **envio dentro**, um círculo de 28px com seta: cinza (`muted/40`) vazio, `secondary` com texto; cresce até ~5 linhas. Enter envia, Shift+Enter quebra a linha. Ao abrir, o foco vai para o campo. Sem comentários, só o campo ("Escreva um comentário…"), sem nota de quem vê. Na gaveta do celular, **Resolver** (`outline` pequeno com ✓, realce neutro, nunca laranja) fica acima da conversa e, resolvida, a mesma faixa com Reabrir. **Central de conversas**: ícone `MessagesSquare` no cabeçalho da liturgia, com o rótulo "Conversas" a partir de `sm`; número em pílula `secondary` (borda `background`) para as conversas da pessoa com novidade, ou ponto `muted-foreground` de 8px quando a novidade é só nas dos outros. A partir de 1024px abre um painel de 360px à direita, colado ao topo (`sticky`, altura da tela, borda à esquerda), que **empurra** a página; abaixo disso, gaveta própria (à direita no tablet, de baixo no celular, 85% da altura) com o **mesmo cabeçalho e conteúdo**. **Cabeçalho**: linha de 36px na mesma altura da linha de ações da página (16/20px do topo), título "Conversas" (display 16px semibold), à direita botões de ícone de 36px (`ghost`, realce `muted/30`): "Marcar tudo como lido" (`CheckCheck`, só quando há não lidas) e Fechar. **Filtro**: seletor segmentado do sistema (`SEGMENT_*`, 12px abaixo), Para você (com o número em `secondary`), Abertas e Resolvidas; Para você em ordem de recência, as outras na ordem do culto; sem conversas suas, abre em Abertas. **Linha** (`px-4 py-3`, divisor `border`, hover `surface-subtle`): a **tarefa é o título** (14/20, até 2 linhas; `semibold` se não lida) com a hora à direita (12px, azul se há novidade para você); embaixo, a origem (bolinha da função de 8px, "Função · item", 12px `muted-foreground`, e "✓ Resolvida" em `success-text` à direita); por fim a última mensagem ("**Nome:** texto", uma linha) e o **número de não lidas** num círculo de 20px à direita (`secondary` nas suas, `muted/50` nas dos outros). A bolinha da função nunca fica sozinha na margem, para não ser lida como "não lida". Passar o mouse ou focar uma linha destaca a tarefa na página (anel `secondary`); abrir rola até ela (`scroll-target-flash`) e a mantém marcada enquanto a conversa estiver aberta. Carregando: três linhas de `Skeleton`. Vazio: ícone num círculo `muted/30`, título curto e uma dica de como chegar lá. **Conversa**: "← Conversas" no desenho do `BackLink`; a tarefa como título (display 16px, até 3 linhas), a origem embaixo (14px) e a linha de ações (Resolver `outline` 32px com realce neutro, nunca laranja; resolvida fica `success-subtle`; "Ver na liturgia" `ghost`), com "Resolvida por X, hora. Comentar reabre." em 12px quando resolvida. A lista de comentários e o campo usam 16px de margem lateral, como o resto do painel. Teclado: abrir leva o foco ao voltar; Esc volta para a lista e, na lista, fecha; voltando, o foco fica na linha da conversa. **Pré-culto e pós-culto**: seções só da aba Mídia (sem item no Roteiro), no topo e no fim, com **um ou mais itens**. Um **divisor como o das seções do culto** ("PRÉ-CULTO", sem complemento) e **"+ Item" à direita** (`ghost` pequeno). Cada item é uma linha da linha do tempo: horário e duração na coluna de horário, **em sequência** (`lib/media-extras.ts#mediaOnlyRanges`: no pré-culto o último termina quando o culto começa; no pós-culto o primeiro começa no término previsto); o **ícone da aba Mídia (`MonitorPlay`) em `foreground`** com o fio da linha do tempo ligando os itens e descendo; **"Mídia" em `foreground`** (preto) no lugar do tipo; o **título** (vazio = "Pré-culto"/"Pós-culto") com **"Editar"** (`ghost` pequeno), os cartões e "+ Ação". Sem itens, para quem edita, o botão tracejado de largura cheia "Adicionar pré-culto" (no desenho do "Adicionar item" do Roteiro). A gaveta do item (`MediaExtraDrawer`) tem título, duração (o `DurationField` do Roteiro) e, embaixo, o intervalo que muda enquanto se edita ("Das 18:45 às 19:00."); "Remover item" (`ghost` em `destructive`) só no que já existe, com Desfazer. **Removidos do Roteiro**: seção no fim da aba com as ações de itens e avisos que saíram do Roteiro, cada grupo identificado pela origem (`Aviso removido: "texto do aviso" · em Avisos` ou `Item removido: "título"`, o nome em `foreground` e o resto em `muted-foreground`) e o botão Descartar. No Roteiro, remover um item ou bloco com notas da Mídia pede confirmação num `AlertDialog`; remover um aviso com notas pede confirmação na própria linha (painel `warning-subtle`, dentro de gavetas não se usa portal). **Pessoas preferenciais** por função (Configurações da mídia): `PeopleField preferred` as mostra primeiro no grupo "Preferenciais", sem excluir as demais. Nos chips do `PeopleField`, a foto de quem é escolhido aparece na hora (antes de salvar); a de quem já estava salvo vem pela prop `images` quando a tela a conhece (dirigentes, equipe do dia, preferenciais). Formulário e equipe do dia em `ResponsiveModal`. A aba só aparece para Mídia e Admin, para dar uma camada a menos de informação a quem não a usa no dia a dia (escolha de tela, não proibição).

### Ações da Mídia no editor de modelos (03/12/2026)
No painel de cada item do modelo (só no modo modelo), uma seção fixa embaixo, com `border-t`: título "Ações da Mídia" (12px, `muted-foreground`), botão "+ Ação" (`outline` `sm`) e a lista de ações em cartões compactos (etiqueta da função com `Tag`, texto, arquivo com o ícone do tipo, editar e remover em `ghost` de ícone). Adicionar e editar abrem os mesmos campos da gaveta da aba Mídia (`MediaEntryFields`), mas **inline** (fundo `muted/30`, Cancelar e Salvar), porque o painel já vive dentro de uma gaveta e não se aninha outra. O resumo do modelo na lista e na escolha do modelo diz "N ações da Mídia".

### Blocos da cifra
Cores por tipo em `components/song/unit-colors.ts` (ver 2.5.3 para a versão escura proposta).

**Cabeçalho do bloco com comentários (aba Cifras da liturgia, dez/2026):** altura de 2.75em (44px na fonte padrão, como o cabeçalho do balão que abre dele; 2.25em no compacto), com nome, repetição, balão e minimizar centralizados na altura. A página da música e o Modo Palco mantêm o cabeçalho mais baixo. O marcador com comentários usa as cores do bloco (as mesmas da pílula de repetição, `repeatBadge`) e o botão de comentar, a cor do texto do bloco; novidade (azul) e resolvida (vazada) não mudam.

### Modo Palco (30/11/2026)
- **Distância do rodapé** igual à dos flutuantes fora do Palco: 16px no celular, 32px a partir de `sm`.
- Do `md` em diante, os cantos vão para as bordas da tela e ganham rótulo ("Cifra inteira"/"Rolagem" à esquerda, "Configurações" à direita); o centro continua no meio.
- **Posições fixas:** embaixo, canto · lado · centro · lado · canto. Mudar de estado troca o conteúdo ou esconde (`invisible`), nunca move.
- Parado: troca de layout · play · configurações; em cima, título, mapa e só o ✕. Rolando: `− pausa +`, o ✕ e moldura azul. Visão geral: troca de layout · `‹ n/N ›` · configurações, ficam sempre na tela, e a música encaixa acima deles. Tocar na metade esquerda volta e na direita avança.
- **Mapa no Palco:** `SongMap fit fitLarge` (chips de 32px, letra de 12px), com anel azul no bloco atual (`activeIndex`).
- Entrada na liturgia: `secondary` `float-label` "Modo Palco", centralizado embaixo, nas abas Roteiro e Cifras.
- **Vista Roteiro** (leitura no púlpito): cabeçalho só com título e ✕; embaixo, relógio na pílula central (mesmo lugar e tamanho do play) e ⚙ à direita. Fonte de leitura a partir de 21px (F). Título do item 1,15F; texto F com entrelinha 1,5; quem faz 0,85F; tipo 0,75F (até 20px) e horário 0,85F (até 24px); margem interna da caixa até 16px. Cabeçalho 18px, relógio 28px.
- **Item do roteiro** (`StageRoteiroItem`): caixa `surface-subtle`. Primeira linha só com o que é curto: ícone e tipo (cor do `UNIT_CONFIG`) à esquerda, horário previsto · duração à direita. Depois título, quem faz (cinza, linha própria) e conteúdo.

## 6. Pendências conhecidas (levantamento de 13/11/2026)

| Item | Números | Observação |
|---|---|---|
| Cor da paleta direta | `zinc` 140 usos (27 arquivos), `red` 45, `amber` 38, `emerald` 37, `rose` 11, `lime` 22, `cyan` 11, `violet` 15 | sobretudo editor de cifra (`BlockBody` 19), `MediaPlayerBar` (15), `unit-colors` (8) |
| `bg-white` / `text-white` / `bg-black` | 14 / 30 / 4 | trocar por tokens na etapa 2 |
| Cores em hex/rgb/hsl no TS | 15 em 6 arquivos | parte é dado (capas, categorias) |
| Tamanhos `text-[Npx]` | 35 | 9–11px abaixo do piso de legibilidade |
| Espaços arbitrários (`p-[..]`, `gap-[..]`) | 46 | converter para os degraus quando possível |
| Rótulos de seção | 5 estilos diferentes | unificar no `overline` |
| Margem lateral de formulários | `px-4 sm:px-6 lg:px-8` em 15 lugares (14 arquivos) | migrar para `px-page` (passo 4 do estudo) |
| `admin/tags`, `admin/holyrics`, feedback | fora do `PageTitleBlock` | migrar |
| Fonte do Google no build da Vercel | falhou uma vez em `next/font` | considerar `next/font/local` |
