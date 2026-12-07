"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  HolyricsConfig,
  HolyricsMatch,
  holyricsFindSong,
  holyricsPing,
  holyricsPopupCreateSong,
  holyricsSetPlaylist,
  loadHolyricsConfig,
} from "@/lib/holyrics";
import { cn } from "@/lib/utils";
import { ClientArrangement, ClientService } from "@/prisma/models";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Circle,
  Link2,
  Loader2,
  Radio,
  RefreshCw,
  Send,
  Settings,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { headerActionClass } from "./headerAction";

/** Quanto tempo o popup procura a música depois de abrir o formulário de criação no Holyrics. */
const WAIT_MS = 120_000;
const POLL_MS = 2_500;
/** Duração do ✓ com destaque (acabou de vincular ou de atualizar) e do "Enviada". */
const DONE_MS = 1_500;
const SENT_MS = 2_500;

type Connection = "checking" | "ok" | "offline" | "token" | "notoken";

// Estado de cada música no popup. Sem entrada = nada acontecendo (vinculada ou ainda não procurada).
type Row =
  | { kind: "searching" }
  | { kind: "similar"; match: HolyricsMatch }
  | { kind: "notfound" }
  | { kind: "waiting"; since: number }
  | { kind: "lost"; at: number }
  | { kind: "linking" }
  | { kind: "updating" }
  | { kind: "done"; at: number }
  | { kind: "error"; message: string; retry: "search" | "update" };

type SongItem = {
  slug: string;
  title: string;
  artist: string | null;
  holyricsId: string | null;
  arrangement: ClientArrangement;
};

type SendState = "idle" | "sending" | "done" | "error";

type Props = {
  service: ClientService;
};

const PROBLEM: Record<Exclude<Connection, "checking" | "ok">, string> = {
  offline: "Holyrics fechado",
  token: "Token sem permissão",
  notoken: "Token não configurado",
};

/**
 * Setlist da liturgia no Holyrics. Resolve tudo no próprio popup: ao abrir, procura no Holyrics as músicas
 * sem vínculo (título igual vincula sozinho; parecido pede confirmação), cria a que não existe (e vincula
 * sozinho quando ela é salva lá), atualiza a letra e envia a setlist, mesmo que falte alguma.
 * O estado fala por ícone, cor e movimento; texto só onde há escolha a fazer.
 */
export default function HolyricsSetlistButton({ service }: Props) {
  const [connection, setConnection] = useState<Connection>("checking");
  const [host, setHost] = useState("");
  const [playlistCount, setPlaylistCount] = useState<number | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [manual, setManual] = useState<Record<string, { open: boolean; value: string; error: string }>>({});
  const [send, setSend] = useState<SendState>("idle");
  const [sendError, setSendError] = useState("");
  const [sentOnce, setSentOnce] = useState(false);

  const configRef = useRef<HolyricsConfig | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const linksRef = useRef(links);
  linksRef.current = links;

  const units = (service.units ?? []).filter((u) => u.arrangement?.song).sort((a, b) => a.order - b.order);
  const songs: SongItem[] = [];
  for (const u of units) {
    const song = u.arrangement!.song!;
    if (songs.some((s) => s.slug === song.slug)) continue;
    songs.push({
      slug: song.slug,
      title: song.title,
      artist: song.artist ?? null,
      holyricsId: song.holyricsId ?? null,
      arrangement: u.arrangement!,
    });
  }
  const songsRef = useRef(songs);
  songsRef.current = songs;

  const linkedId = (slug: string, base: string | null) => linksRef.current[slug] ?? base;
  const idOf = (slug: string) => links[slug] ?? songs.find((s) => s.slug === slug)?.holyricsId ?? null;

  const unitSlugs = units.map((u) => u.arrangement!.song!.slug);
  const linkedCount = unitSlugs.filter((slug) => idOf(slug)).length;
  const allLinked = linkedCount === unitSlugs.length;

  function setRow(slug: string, row: Row | null) {
    setRows((prev) => {
      const next = { ...prev };
      if (row) next[slug] = row;
      else delete next[slug];
      return next;
    });
  }

  function patchManual(slug: string, changes: Partial<{ open: boolean; value: string; error: string }>) {
    setManual((prev) => ({ ...prev, [slug]: { ...(prev[slug] ?? { open: false, value: "", error: "" }), ...changes } }));
  }

  /** ✓ com destaque por um instante e depois volta ao normal. */
  function flashDone(slug: string) {
    const at = Date.now();
    setRow(slug, { kind: "done", at });
    setTimeout(() => setRows((prev) => {
      const row = prev[slug];
      if (row?.kind !== "done" || row.at !== at) return prev;
      const next = { ...prev };
      delete next[slug];
      return next;
    }), DONE_MS);
  }

  async function checkConnection(): Promise<boolean> {
    setConnection("checking");
    const c = await loadHolyricsConfig();
    configRef.current = c;
    setHost(c.host);
    if (!c.token) {
      setConnection("notoken");
      return false;
    }
    const r = await holyricsPing(c.token, c.host);
    if (r.ok) {
      setConnection("ok");
      setPlaylistCount(r.playlistCount);
      return true;
    }
    setConnection(r.reason);
    return false;
  }

  async function linkSong(song: SongItem, id: string): Promise<boolean> {
    setRow(song.slug, { kind: "linking" });
    try {
      const res = await fetch(`/api/songs/${song.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ holyricsId: id }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setRow(song.slug, { kind: "error", message: "Não foi possível salvar o vínculo", retry: "search" });
      return false;
    }
    setLinks((prev) => ({ ...prev, [song.slug]: id }));
    setManual((prev) => ({ ...prev, [song.slug]: { open: false, value: "", error: "" } }));
    flashDone(song.slug);
    return true;
  }

  async function searchSong(song: SongItem) {
    const c = configRef.current;
    if (!c) return;
    setRow(song.slug, { kind: "searching" });
    try {
      const match = await holyricsFindSong(c.token, c.host, song.title);
      if (match?.exact) await linkSong(song, match.id);
      else if (match) setRow(song.slug, { kind: "similar", match });
      else setRow(song.slug, { kind: "notfound" });
    } catch (e) {
      setRow(song.slug, { kind: "error", message: (e as Error).message, retry: "search" });
    }
  }

  async function handleOpen() {
    if (send !== "sending") setSend("idle");
    const ok = await checkConnection();
    if (!ok) return;
    // Procura uma a uma as que estão sem vínculo e paradas (não mexe em quem está aguardando ou criando).
    for (const song of songsRef.current) {
      if (linkedId(song.slug, song.holyricsId)) continue;
      const row = rowsRef.current[song.slug];
      if (!row || row.kind === "error" || row.kind === "notfound" || row.kind === "lost") await searchSong(song);
    }
  }

  async function createSong(song: SongItem) {
    const c = configRef.current;
    if (!c) return;
    try {
      await holyricsPopupCreateSong(song.title, song.artist, song.arrangement, c.host);
      setRow(song.slug, { kind: "waiting", since: Date.now() });
    } catch {
      setRow(song.slug, { kind: "error", message: "Holyrics não respondeu", retry: "search" });
    }
  }

  async function updateSong(song: SongItem) {
    const c = configRef.current;
    if (!c) return;
    setRow(song.slug, { kind: "updating" });
    try {
      await holyricsPopupCreateSong(song.title, song.artist, song.arrangement, c.host);
    } catch {
      setRow(song.slug, { kind: "error", message: "Holyrics não respondeu", retry: "update" });
    }
  }

  async function linkManually(song: SongItem) {
    const id = manual[song.slug]?.value.trim();
    if (!id) return;
    const ok = await linkSong(song, id);
    if (!ok) patchManual(song.slug, { open: true, error: "Não foi possível vincular" });
  }

  async function sendSetlist() {
    const c = configRef.current;
    if (!c) return;
    setSend("sending");
    setSendError("");
    try {
      const ids = unitSlugs.map((slug) => idOf(slug)).filter((id): id is string => !!id);
      await holyricsSetPlaylist(c.token, c.host, ids);
      setPlaylistCount(ids.length);
      setSentOnce(true);
      setSend("done");
      setTimeout(() => setSend((s) => (s === "done" ? "idle" : s)), SENT_MS);
    } catch (e) {
      setSendError((e as Error).message);
      setSend("error");
    }
  }

  // Enquanto há formulário de criação aberto no Holyrics, procura a música salva e vincula sozinho.
  const hasWaiting = Object.values(rows).some((r) => r.kind === "waiting");
  useEffect(() => {
    if (!hasWaiting) return;
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        for (const song of songsRef.current) {
          const row = rowsRef.current[song.slug];
          if (row?.kind !== "waiting") continue;
          if (Date.now() - row.since > WAIT_MS) {
            setRow(song.slug, { kind: "lost", at: Date.now() });
            patchManual(song.slug, { open: true, error: "" });
            continue;
          }
          const c = configRef.current;
          if (!c) continue;
          try {
            const match = await holyricsFindSong(c.token, c.host, song.title);
            if (match?.exact && rowsRef.current[song.slug]?.kind === "waiting") await linkSong(song, match.id);
          } catch {
            // Holyrics ocupado ou fechado: tenta na próxima volta.
          }
        }
      } finally {
        busy = false;
      }
    }, POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasWaiting]);

  const online = connection === "ok";
  const problem = connection === "checking" || connection === "ok" ? "" : PROBLEM[connection];

  function renderRow(song: SongItem, key: string) {
    const row = rows[song.slug];
    const linked = !!idOf(song.slug);
    const m = manual[song.slug];
    let icon: React.ReactNode;
    let right: React.ReactNode = null;
    let below: React.ReactNode = null;

    const manualField = m?.open && (
      <div className="mt-1.5 ml-6 flex gap-1.5">
        <Input
          autoFocus
          value={m.value}
          onChange={(e) => patchManual(song.slug, { value: e.target.value, error: "" })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              linkManually(song);
            }
          }}
          placeholder="ID no Holyrics"
          aria-label={`ID de ${song.title} no Holyrics`}
          aria-invalid={!!m.error}
          title={m.error || undefined}
          className={cn("h-8 min-w-0 flex-1 font-mono text-sm", m.error && "holyrics-shake")}
        />
        <Button type="button" size="sm" variant="outline" disabled={!m.value.trim()} onClick={() => linkManually(song)}>
          Vincular
        </Button>
      </div>
    );

    const iconButton = (label: string, onClick: () => void, child: React.ReactNode, extra?: string, pressed?: boolean) => (
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={pressed}
        onClick={onClick}
        disabled={!online}
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-info-subtle aria-pressed:text-info-text",
          extra
        )}
      >
        {child}
      </button>
    );

    if (row?.kind === "searching" || row?.kind === "linking") {
      icon = <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-label="Procurando" />;
    } else if (row?.kind === "updating") {
      icon = <Loader2 className="size-4 shrink-0 animate-spin text-success" aria-label="Atualizando" />;
      right = (
        <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => flashDone(song.slug)}>
          Pronto
        </Button>
      );
      below = (
        <p className="mt-0.5 ml-6 text-xs text-info-text">
          No Holyrics: <strong>Atualizar a existente</strong>
        </p>
      );
    } else if (row?.kind === "error") {
      icon = <XCircle className="size-4 shrink-0 text-danger" aria-label="Erro" />;
      right = iconButton(`${row.message}. Tentar de novo`, () => (row.retry === "update" ? updateSong(song) : searchSong(song)), <RefreshCw className="size-3.5" />);
    } else if (linked) {
      icon = (
        <span key={row?.kind === "done" ? row.at : "ok"} className={cn("inline-flex shrink-0", row?.kind === "done" && "animate-motion-appear")}>
          <CheckCircle2 className="size-4 text-success" aria-label="Vinculada" />
        </span>
      );
      right = iconButton(
        "Atualizar letra no Holyrics",
        () => updateSong(song),
        <RefreshCw className="size-3.5" />,
        "[@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
      );
    } else if (row?.kind === "similar") {
      icon = <AlertCircle className="size-4 shrink-0 text-warning" aria-label="Título parecido" />;
      below = (
        <div className="mt-1 ml-6 flex items-center gap-1.5 text-sm text-muted-foreground">
          <span className="min-w-0 flex-1 truncate" title={row.match.title}>≈ {row.match.title}</span>
          <Button type="button" size="sm" className="h-7" onClick={() => linkSong(song, row.match.id)}>
            Vincular
          </Button>
          {iconButton("Não é essa", () => setRow(song.slug, { kind: "notfound" }), <X className="size-3.5" />)}
        </div>
      );
    } else if (row?.kind === "waiting") {
      icon = <Loader2 className="size-4 shrink-0 animate-spin text-success" aria-label="Aguardando" />;
      right = (
        <>
          <span className="shrink-0 text-xs text-muted-foreground">salve no Holyrics</span>
          {iconButton("Cancelar", () => setRow(song.slug, { kind: "notfound" }), <X className="size-3.5" />)}
        </>
      );
      below = (
        <div className="mt-1.5 ml-6 h-0.5 overflow-hidden rounded-full bg-muted/30" aria-hidden="true">
          <div
            className="h-full bg-success"
            style={{ animation: `holyrics-drain ${WAIT_MS}ms linear forwards`, animationDelay: `-${Date.now() - row.since}ms` }}
          />
        </div>
      );
    } else if (row?.kind === "notfound" || row?.kind === "lost") {
      icon = <Circle className="size-4 shrink-0 text-warning" aria-label="Não está no Holyrics" />;
      right =
        row.kind === "lost" ? (
          <>
            <span className="shrink-0 text-xs text-warning-text">não encontrada</span>
            {iconButton("Procurar de novo", () => searchSong(song), <RefreshCw className="size-3.5" />)}
          </>
        ) : (
          <>
            {iconButton("Vincular pelo ID", () => patchManual(song.slug, { open: !m?.open, error: "" }), <Link2 className="size-3.5" />, undefined, !!m?.open)}
            <Button type="button" size="sm" className="h-7" disabled={!online} onClick={() => createSong(song)}>
              Criar
            </Button>
          </>
        );
      below = manualField;
    } else {
      icon = <Circle className="size-4 shrink-0 text-muted-foreground" aria-label="Sem vínculo" />;
    }

    return (
      <li key={key} className={cn("group rounded-md px-2 py-1.5", row?.kind === "done" && "holyrics-flash")}>
        <div className="flex min-h-7 items-center gap-2">
          {icon}
          <span
            key={row?.kind === "lost" ? row.at : undefined}
            title={song.title}
            className={cn(
              "min-w-0 flex-1 truncate text-sm font-medium",
              !linked && "text-muted-foreground",
              row?.kind === "lost" && "holyrics-shake"
            )}
          >
            {song.title}
          </span>
          {right}
        </div>
        {below}
      </li>
    );
  }

  let sendButton: React.ReactNode;
  if (send === "sending") {
    sendButton = (
      <Button type="button" className="w-full" disabled>
        <Loader2 className="animate-spin" /> Enviando
      </Button>
    );
  } else if (send === "done") {
    sendButton = (
      <Button type="button" className="w-full bg-success text-success-foreground hover:bg-success" tabIndex={-1}>
        <Check className="animate-motion-appear" /> Enviada
      </Button>
    );
  } else if (send === "error") {
    sendButton = (
      <Button type="button" variant="destructive" className="w-full" title={sendError} onClick={sendSetlist}>
        <RefreshCw /> Falhou · tentar de novo
      </Button>
    );
  } else {
    const label = sentOnce ? "Enviar de novo" : allLinked ? "Enviar setlist" : `Enviar ${linkedCount} de ${unitSlugs.length}`;
    sendButton = (
      <Button
        type="button"
        variant={sentOnce ? "outline" : "default"}
        className="w-full"
        disabled={!online || linkedCount === 0}
        onClick={sendSetlist}
      >
        <Send /> {label}
      </Button>
    );
  }

  const replaces =
    online && !sentOnce && send === "idle" && linkedCount > 0 && playlistCount
      ? playlistCount === 1
        ? "Substitui o item atual"
        : `Substitui os ${playlistCount} itens atuais`
      : "";

  return (
    <Popover onOpenChange={(open) => open && handleOpen()}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={allLinked ? "Holyrics" : "Holyrics: há música sem vínculo"}
          title="Holyrics"
          className={headerActionClass}
        >
          <span className="relative inline-flex">
            {send === "sending" ? <Loader2 className="animate-spin" /> : <Radio />}
            {!allLinked && (
              <span className="absolute -right-1 -top-0.5 size-2 rounded-full bg-warning" aria-hidden="true" />
            )}
          </span>
          <span className="hidden sm:inline">Holyrics</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[min(23rem,calc(100vw-1rem))] p-0" align="end">
        <div className="flex items-center gap-2 py-2 pr-2 pl-3">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Holyrics</span>
          <span
            className={cn(
              "size-2 shrink-0 rounded-full",
              connection === "checking" ? "animate-pulse bg-muted-foreground" : online ? "bg-success" : "bg-danger"
            )}
            title={connection === "checking" ? "Verificando" : online ? "Conectado" : problem}
            aria-label={connection === "checking" ? "Verificando" : online ? "Conectado" : problem}
            role="img"
          />
          <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{host}</span>
          <Link
            href="/admin/holyrics"
            title="Configurar Holyrics"
            aria-label="Configurar Holyrics"
            className="ml-auto inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/30 hover:text-foreground"
          >
            <Settings className="size-4" />
          </Link>
        </div>

        {problem && (
          <div className="mx-3 mb-2 flex items-center gap-2 rounded-md bg-danger-subtle py-1 pr-1 pl-2.5 text-sm font-medium text-danger-text">
            <XCircle className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">{problem}</span>
            <Button type="button" size="sm" variant="ghost" className="h-7" onClick={handleOpen}>
              Verificar
            </Button>
          </div>
        )}

        {units.length === 0 ? (
          <p className="border-t px-3 py-3 text-sm text-muted-foreground">Nenhuma música na liturgia.</p>
        ) : (
          <ul className="max-h-[min(60vh,26rem)] overflow-y-auto border-y px-1 py-1">
            {units.map((u, i) => {
              const song = songs.find((s) => s.slug === u.arrangement!.song!.slug)!;
              return renderRow(song, `${i}-${song.slug}`);
            })}
          </ul>
        )}

        {units.length > 0 && (
          <div className="flex flex-col gap-1.5 p-3">
            {sendButton}
            {replaces && <p className="text-center text-xs text-muted-foreground">{replaces}</p>}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
