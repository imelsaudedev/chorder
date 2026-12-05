"use client";

import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePointerSort } from "@/hooks/usePointerSort";
import PeopleField from "@/components/service/PeopleField";
import { Textarea } from "@/components/ui/textarea";
import { ClientServiceUnit } from "@/prisma/models";
import { GripVertical, Minus, Plus, Trash2 } from "lucide-react";
import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { usePlanMode } from "./planMode";
import { avisoKey } from "@/lib/media-keys";
import { useMediaNoteCount, notesLabel } from "./mediaNotes";
import { DRAWER_SCROLL_ATTR, FocusTextField, useCompactDrawer } from "./compactDrawer";
import {
  AvisosMeta,
  EncenacaoMeta,
  FalaMeta,
  LeituraMeta,
  OutroMeta,
  SermaoMeta,
  VideoMeta,
} from "./unitSummary";

// Formulários de edição por tipo de item (exceto Música, que tem fluxo
// próprio de busca em ServiceItemDrawer). Adicionar e editar são o mesmo
// fluxo: a unidade já existe (criada em branco por ServiceSectionBlock antes
// do formulário abrir) — por isso só existe `onUpdate`, nunca `onAdd`.
//
// Quando `isNew` é true e o usuário fecha ou troca de item sem preencher
// nada, o item recém-criado é removido sozinho via `onDiscard` — pra isso
// continuar parecendo, pro usuário, que nada aconteceu. Essa checagem é
// exposta via ref (`discardIfBlank`) pro componente pai chamar explicitamente
// nos pontos reais de "fechar"/"trocar de item" — não faz isso sozinho ao
// desmontar, porque o React (em desenvolvimento, Strict Mode) monta, desmonta
// e remonta todo componente novo uma vez para testar robustez, e isso
// apagaria o item recém-criado antes mesmo dele aparecer na tela.

export type UnitFormHandle = { discardIfBlank: () => void };

type UnitFormBaseProps = {
  unit: ClientServiceUnit;
  isNew: boolean;
  onUpdate: (changes: Partial<ClientServiceUnit>) => void;
  onDiscard: () => void;
  onDone: () => void;
};

// Aplica as mudanças ao plano enquanto o usuário digita (debounce curto), sem
// botão de salvar por card. `commit` aplica na hora (ao concluir) e a
// alteração pendente também é aplicada ao desmontar, para não perder o que foi
// digitado se o painel trocar de item antes do debounce.
const LIVE_COMMIT_DELAY_MS = 400;

export function useLiveCommit(
  build: () => Partial<ClientServiceUnit>,
  onUpdate: (changes: Partial<ClientServiceUnit>) => void
) {
  const buildRef = useRef(build);
  const updateRef = useRef(onUpdate);
  buildRef.current = build;
  updateRef.current = onUpdate;
  const pending = useRef(false);
  const signature = JSON.stringify(build());
  // Assinatura já aplicada ao plano; evita marcar como alterado só por abrir o painel
  // (e o remount duplo do Strict Mode).
  const applied = useRef(signature);

  const commit = useCallback(() => {
    pending.current = false;
    const changes = buildRef.current();
    applied.current = JSON.stringify(changes);
    updateRef.current(changes);
  }, []);

  useEffect(() => {
    if (signature === applied.current) return;
    pending.current = true;
    const id = setTimeout(commit, LIVE_COMMIT_DELAY_MS);
    return () => clearTimeout(id);
  }, [signature, commit]);

  useEffect(
    () => () => {
      if (pending.current) commit();
    },
    [commit]
  );

  return commit;
}

// --- Peças compartilhadas ---

// Corpo rolável + rodapé fixo com o botão de salvar. O envio pelo <form>
// permite confirmar com Enter e usa a validação nativa dos campos.
function FormShell({
  onSubmit,
  children,
}: {
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div
        {...{ [DRAWER_SCROLL_ATTR]: "" }}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4"
      >
        {children}
      </div>
    </form>
  );
}

function Field({
  label,
  required = false,
  children,
}: {
  label: string;
  /** Campo que o item precisa para ficar completo: ganha a marca "necessário". */
  required?: boolean;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
        {required && <span className="font-normal text-warning-text"> · necessário</span>}
      </Label>
      {children(id)}
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
  required = false,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  required?: boolean;
  /** Teclado do celular (ex.: "url" para links). */
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  // Só destaca enquanto estiver vazio; preenchido, o campo volta ao normal.
  const missing = required && !value.trim();
  // Na gaveta do celular nada pega o foco ao abrir: o teclado subiria junto
  // com a gaveta e cobriria metade do formulário antes da pessoa ver o item.
  const compact = useCompactDrawer() !== null;
  return (
    <Field label={label} required={missing}>
      {(id) => (
        <Input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus && !compact}
          autoComplete="off"
          inputMode={inputMode}
          autoCapitalize={inputMode === "url" ? "none" : undefined}
          enterKeyHint="next"
          className={missing ? "h-11 border-warning" : "h-11"}
        />
      )}
    </Field>
  );
}

function AreaField({
  label,
  value,
  onChange,
  placeholder,
  rows,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows: number;
}) {
  const compact = useCompactDrawer() !== null;
  if (compact) {
    return <FocusTextField label={label} value={value} onChange={onChange} placeholder={placeholder} />;
  }
  return (
    <Field label={label}>
      {(id) => (
        <Textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          style={{ minHeight: `${rows * 1.5 + 1}rem` }}
          className="max-h-[40dvh] resize-y sm:max-h-[60dvh]"
        />
      )}
    </Field>
  );
}

// Duração como stepper (− 5 min +): números redondos são o caso comum, então os
// botões são mais rápidos que digitar; o campo no meio ainda aceita digitar
// (inclusive meio minuto). Fica compacto, alinhado à esquerda.
export function DurationField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const current = value === "" ? 0 : parseFloat(value) || 0;
  const change = (delta: number) =>
    onChange(String(Math.max(0, Math.round((current + delta) * 10) / 10)));

  return (
    <Field label="Duração">
      {(id) => (
        <ButtonGroup>
          <Button
            type="button"
            variant="outline"
            className="size-11 cursor-pointer"
            aria-label="Diminuir a duração em 1 minuto"
            disabled={current <= 0}
            onClick={() => change(-1)}
          >
            <Minus className="w-4 h-4" />
          </Button>
          <div className="relative">
            <Input
              id={id}
              type="number"
              inputMode="decimal"
              min={0}
              step={0.5}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="—"
              className="h-11 w-20 rounded-none pr-9 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground"
            >
              min
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            className="size-11 cursor-pointer"
            aria-label="Aumentar a duração em 1 minuto"
            onClick={() => change(1)}
          >
            <Plus className="w-4 h-4" />
          </Button>
        </ButtonGroup>
      )}
    </Field>
  );
}

function parseDuration(value: string): number | null {
  if (!value) return null;
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

// --- Versão da Bíblia ---

const BIBLE_VERSIONS = ["A21", "ACF", "ARA", "ARC", "NAA", "NTLH", "NVI", "NVT"];
const OTHER_VERSION = "__outra";

// Seletor com as versões mais comuns; "Outra…" abre um campo para digitar.
function VersionField({
  value,
  onChange,
  required,
}: {
  value: string;
  onChange: (value: string) => void;
  required: boolean;
}) {
  const known = BIBLE_VERSIONS.includes(value);
  // "Outra" fica ativo se o usuário escolheu, ou se o valor salvo não é de uma versão da lista.
  const [otherChosen, setOtherChosen] = useState(!!value && !known);
  const isOther = otherChosen || (!!value && !known);
  const missing = required && !value.trim();

  return (
    <Field label="Versão" required={missing}>
      {(id) => (
        <div className="flex flex-col gap-2">
          <Select
            value={isOther ? OTHER_VERSION : value || undefined}
            onValueChange={(next) => {
              if (next === OTHER_VERSION) {
                setOtherChosen(true);
                if (known) onChange("");
              } else {
                setOtherChosen(false);
                onChange(next);
              }
            }}
          >
            <SelectTrigger
              id={id}
              aria-label="Versão da Bíblia"
              className={`w-full cursor-pointer data-[size=default]:h-11 ${missing ? "border-warning" : ""}`}
            >
              <SelectValue placeholder="Escolher" />
            </SelectTrigger>
            <SelectContent>
              {BIBLE_VERSIONS.map((v) => (
                <SelectItem key={v} value={v} className="min-h-11 cursor-pointer">
                  {v}
                </SelectItem>
              ))}
              <SelectItem value={OTHER_VERSION} className="min-h-11 cursor-pointer">
                Outra…
              </SelectItem>
            </SelectContent>
          </Select>
          {isOther && (
            <Input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Qual versão?"
              aria-label="Outra versão"
              autoComplete="off"
              className={`h-11 ${missing ? "border-warning" : ""}`}
              autoFocus={otherChosen && !value}
            />
          )}
        </div>
      )}
    </Field>
  );
}

// --- Fala / Oração ---

export const FalaUnitForm = forwardRef<UnitFormHandle, UnitFormBaseProps & { unitType: "FALA" | "ORACAO" }>(
  function FalaUnitForm({ unit, unitType, isNew, onUpdate, onDiscard, onDone }, ref) {
    const existingMeta = unit.metadata as FalaMeta | null;

    const [label, setLabel] = useState(unit.label ?? "");
    const [speaker, setSpeaker] = useState(existingMeta?.speaker ?? "");
    const [description, setDescription] = useState(existingMeta?.description ?? "");
    const [duration, setDuration] = useState(
      unit.durationMin != null ? String(unit.durationMin) : ""
    );
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        // No modelo, um item em branco é um estado válido (o esqueleto da
        // liturgia) — só descarta sozinho no culto de verdade.
        if (!isNew || saved || mode === "template") return;
        const stillBlank = !label.trim() && !speaker.trim() && !description.trim() && !duration;
        if (stillBlank) onDiscard();
      },
    }));

    function buildChanges(): Partial<ClientServiceUnit> {
      const metadata = {
        speaker: speaker.trim() || null,
        description: description.trim() || null,
      };
      return { label: label.trim() || null, metadata, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <TextField
          label="Título"
          value={label}
          onChange={setLabel}
          placeholder="Ex: Boas-vindas, Apresentação dos visitantes..."
          autoFocus
        />
        <TextField
          label="Quem faz"
          required={mode !== "template"}
          value={speaker}
          onChange={setSpeaker}
          placeholder="Ex: Dirigente, Pastor João..."
        />
        <DurationField value={duration} onChange={setDuration} />
        <AreaField
          label="Descrição"
          value={description}
          onChange={setDescription}
          placeholder={
            unitType === "ORACAO"
              ? "Motivos de oração, texto a ser lido ou observações..."
              : "Roteiro da fala, pontos que não podem faltar ou observações..."
          }
          rows={9}
        />
      </FormShell>
    );
  }
);

// --- Outro ---

// Item genérico: título (o que torna o item útil), duração e uma descrição livre.
export const OutroUnitForm = forwardRef<UnitFormHandle, UnitFormBaseProps>(
  function OutroUnitForm({ unit, isNew, onUpdate, onDiscard, onDone }, ref) {
    const existingMeta = unit.metadata as OutroMeta | null;

    const [label, setLabel] = useState(unit.label ?? "");
    const [description, setDescription] = useState(existingMeta?.description ?? "");
    const [duration, setDuration] = useState(
      unit.durationMin != null ? String(unit.durationMin) : ""
    );
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        if (!isNew || saved || mode === "template") return;
        if (!label.trim() && !description.trim() && !duration) onDiscard();
      },
    }));

    function buildChanges(): Partial<ClientServiceUnit> {
      const metadata = { description: description.trim() || null };
      return { label: label.trim() || null, metadata, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <TextField
          label="Título"
          required={mode !== "template"}
          value={label}
          onChange={setLabel}
          placeholder="Ex: Ceia, Batismo, Vídeo, Dinâmica..."
          autoFocus
        />
        <DurationField value={duration} onChange={setDuration} />
        <AreaField
          label="Descrição"
          value={description}
          onChange={setDescription}
          placeholder="Detalhes, quem conduz ou observações..."
          rows={9}
        />
      </FormShell>
    );
  }
);

// --- Vídeo ---

// Só na liturgia da igreja. O link (ou nome do arquivo) é de quem monta o roteiro e
// aparece para a Mídia, que é quem toca o vídeo.
export const VideoUnitForm = forwardRef<UnitFormHandle, UnitFormBaseProps>(
  function VideoUnitForm({ unit, isNew, onUpdate, onDiscard, onDone }, ref) {
    const existingMeta = unit.metadata as VideoMeta | null;

    const [label, setLabel] = useState(unit.label ?? "");
    const [link, setLink] = useState(existingMeta?.link ?? "");
    const [description, setDescription] = useState(existingMeta?.description ?? "");
    const [duration, setDuration] = useState(
      unit.durationMin != null ? String(unit.durationMin) : ""
    );
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        if (!isNew || saved || mode === "template") return;
        if (!label.trim() && !link.trim() && !description.trim() && !duration) onDiscard();
      },
    }));

    function buildChanges(): Partial<ClientServiceUnit> {
      const metadata = { link: link.trim() || null, description: description.trim() || null };
      return { label: label.trim() || null, metadata, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <TextField
          label="Título"
          required={mode !== "template"}
          value={label}
          onChange={setLabel}
          placeholder="Ex: Testemunho, Vídeo missionário..."
          autoFocus
        />
        <DurationField value={duration} onChange={setDuration} />
        <TextField
          label="Link ou arquivo"
          value={link}
          onChange={setLink}
          placeholder="Link do YouTube ou do Drive, ou nome do arquivo"
          inputMode="url"
        />
        <AreaField
          label="Observações"
          value={description}
          onChange={setDescription}
          placeholder="Onde começa e termina, áudio, legenda..."
          rows={6}
        />
      </FormShell>
    );
  }
);

// --- Encenação ---

// Só na liturgia da igreja. Quem faz é texto livre: costuma ser um grupo.
export const EncenacaoUnitForm = forwardRef<UnitFormHandle, UnitFormBaseProps>(
  function EncenacaoUnitForm({ unit, isNew, onUpdate, onDiscard, onDone }, ref) {
    const existingMeta = unit.metadata as EncenacaoMeta | null;

    const [label, setLabel] = useState(unit.label ?? "");
    const [speaker, setSpeaker] = useState(existingMeta?.speaker ?? "");
    const [description, setDescription] = useState(existingMeta?.description ?? "");
    const [duration, setDuration] = useState(
      unit.durationMin != null ? String(unit.durationMin) : ""
    );
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        if (!isNew || saved || mode === "template") return;
        if (!label.trim() && !speaker.trim() && !description.trim() && !duration) onDiscard();
      },
    }));

    function buildChanges(): Partial<ClientServiceUnit> {
      const metadata = { speaker: speaker.trim() || null, description: description.trim() || null };
      return { label: label.trim() || null, metadata, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <TextField
          label="Título"
          required={mode !== "template"}
          value={label}
          onChange={setLabel}
          placeholder="Ex: O filho pródigo, Esquete de Natal..."
          autoFocus
        />
        <TextField
          label="Quem faz"
          required={mode !== "template"}
          value={speaker}
          onChange={setSpeaker}
          placeholder="Ex: Grupo de teatro, Jovens..."
        />
        <DurationField value={duration} onChange={setDuration} />
        <AreaField
          label="Descrição"
          value={description}
          onChange={setDescription}
          placeholder="Roteiro, quem participa ou observações..."
          rows={9}
        />
      </FormShell>
    );
  }
);

// --- Leitura ---

export const LeituraUnitForm = forwardRef<UnitFormHandle, UnitFormBaseProps>(
  function LeituraUnitForm({ unit, isNew, onUpdate, onDiscard, onDone }, ref) {
    const existingMeta = unit.metadata as LeituraMeta | null;

    const [label, setLabel] = useState(unit.label ?? "");
    const [speaker, setSpeaker] = useState(existingMeta?.speaker ?? "");
    const [version, setVersion] = useState(existingMeta?.version ?? "");
    const [text, setText] = useState(existingMeta?.text ?? "");
    const [duration, setDuration] = useState(
      unit.durationMin != null ? String(unit.durationMin) : ""
    );
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        // No modelo, um item em branco é um estado válido (o esqueleto da
        // liturgia) — só descarta sozinho no culto de verdade.
        if (!isNew || saved || mode === "template") return;
        const stillBlank = !label.trim() && !speaker.trim() && !version.trim() && !text.trim() && !duration;
        if (stillBlank) onDiscard();
      },
    }));

    function buildChanges(): Partial<ClientServiceUnit> {
      const metadata = {
        speaker: speaker.trim() || null,
        version: version.trim() || null,
        text: text.trim() || null,
      };
      return { label: label.trim() || null, metadata, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <TextField
          label="Referência"
          value={label}
          onChange={setLabel}
          placeholder="Ex: João 3:16, Salmo 23..."
          autoFocus
        />
        <TextField
          label="Quem faz"
          value={speaker}
          onChange={setSpeaker}
          placeholder="Ex: Ana, Dirigente..."
        />
        <VersionField value={version} onChange={setVersion} required={mode !== "template"} />
        <DurationField value={duration} onChange={setDuration} />
        <AreaField
          label="Texto"
          value={text}
          onChange={setText}
          placeholder="Cole o texto da passagem aqui..."
          rows={9}
        />
      </FormShell>
    );
  }
);

// --- Sermão ---

export const SermaoUnitForm = forwardRef<UnitFormHandle, UnitFormBaseProps>(
  function SermaoUnitForm({ unit, isNew, onUpdate, onDiscard, onDone }, ref) {
    const existingMeta = unit.metadata as SermaoMeta | null;

    const [label, setLabel] = useState(unit.label ?? "");
    const [preacher, setPreacher] = useState(existingMeta?.preacher ?? "");
    // conta do pregador, quando escolhido entre as pessoas do sistema (nome digitado fica sem conta)
    const [preacherId, setPreacherId] = useState(existingMeta?.preacherId ?? null);
    const [reference, setReference] = useState(existingMeta?.reference ?? "");
    const [description, setDescription] = useState(existingMeta?.description ?? "");
    const [duration, setDuration] = useState(
      unit.durationMin != null ? String(unit.durationMin) : ""
    );
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        // No modelo, um item em branco é um estado válido (o esqueleto da
        // liturgia) — só descarta sozinho no culto de verdade.
        if (!isNew || saved || mode === "template") return;
        const stillBlank =
          !label.trim() && !preacher.trim() && !reference.trim() && !description.trim() && !duration;
        if (stillBlank) onDiscard();
      },
    }));

    function buildChanges(): Partial<ClientServiceUnit> {
      const metadata = {
        preacher: preacher.trim() || null,
        preacherId: preacher.trim() ? preacherId : null,
        reference: reference.trim() || null,
        description: description.trim() || null,
      };
      return { label: label.trim() || null, metadata, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <TextField
          label="Tema"
          value={label}
          onChange={setLabel}
          placeholder="Ex: A graça que transforma..."
          autoFocus
        />
        <Field label="Pregador" required={mode !== "template" && !preacher.trim()}>
          {(id) => (
            <PeopleField
              id={id}
              kind="preacher"
              size="lg"
              max={1}
              warn={mode !== "template" && !preacher.trim()}
              value={preacher ? [{ userId: preacherId, name: preacher }] : []}
              onChange={(next) => {
                setPreacher(next[0]?.name ?? "");
                setPreacherId(next[0]?.userId ?? null);
              }}
              placeholder="Buscar pessoa ou digitar o nome"
            />
          )}
        </Field>
        <DurationField value={duration} onChange={setDuration} />
        <TextField
          label="Referência bíblica"
          value={reference}
          onChange={setReference}
          placeholder="Ex: João 3:16, Rm 8:28..."
        />
        <AreaField
          label="Notas"
          value={description}
          onChange={setDescription}
          placeholder="Pontos principais do sermão, ilustrações ou observações..."
          rows={9}
        />
      </FormShell>
    );
  }
);

// --- Avisos ---

type AvisosItem = { id: string; text: string };

export const AvisosUnitForm = forwardRef<UnitFormHandle, UnitFormBaseProps>(
  function AvisosUnitForm({ unit, isNew, onUpdate, onDiscard, onDone }, ref) {
    const existingMeta = unit.metadata as AvisosMeta | null;
    const existingItems = existingMeta?.items ?? [];

    const [items, setItems] = useState<AvisosItem[]>(
      existingItems.length ? existingItems : [{ id: crypto.randomUUID(), text: "" }]
    );
    const [duration, setDuration] = useState(
      unit.durationMin != null ? String(unit.durationMin) : ""
    );
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();
    const listRef = useRef<HTMLDivElement>(null);
    const formId = useId();
    // Mensagem para leitores de tela ao reordenar pelo teclado.
    const [announcement, setAnnouncement] = useState("");

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        // No modelo, um item em branco é um estado válido (o esqueleto da
        // liturgia) — só descarta sozinho no culto de verdade.
        if (!isNew || saved || mode === "template") return;
        const stillBlank = items.every((item) => !item.text.trim()) && !duration;
        if (stillBlank) onDiscard();
      },
    }));

    function updateItemText(id: string, text: string) {
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, text } : item)));
    }

    // Aviso com notas da Mídia: pede confirmação na própria linha antes de remover.
    const noteCount = useMediaNoteCount();
    const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
    function removeItem(id: string) {
      if (noteCount(avisoKey(unit.clientId, id)) > 0 && confirmRemoveId !== id) return setConfirmRemoveId(id);
      setConfirmRemoveId(null);
      setItems((prev) => prev.filter((item) => item.id !== id));
    }

    const moveItem = useCallback((from: number, to: number) => {
      setItems((prev) => {
        const next = [...prev];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
    }, []);

    function addItem() {
      setItems((prev) => [...prev, { id: crypto.randomUUID(), text: "" }]);
      // Foca o campo recém-criado depois que ele entra na tela.
      requestAnimationFrame(() => {
        const inputs = listRef.current?.querySelectorAll<HTMLInputElement>("input");
        inputs?.[inputs.length - 1]?.focus();
      });
    }

    function buildChanges(): Partial<ClientServiceUnit> {
      const cleanItems = items
        .map((item) => ({ ...item, text: item.text.trim() }))
        .filter((item) => item.text);
      return { label: null, metadata: { items: cleanItems }, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <DurationField value={duration} onChange={setDuration} />
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Avisos</span>
          <div role="status" aria-live="polite" className="sr-only">
            {announcement}
          </div>
          <div ref={listRef} data-sort-list={`aviso-${formId}`} className="flex flex-col gap-2">
            {items.map((item, i) => (
              <SortableAvisoRow
                key={item.id}
                item={item}
                index={i}
                count={items.length}
                formId={formId}
                onChange={(text) => updateItemText(item.id, text)}
                onRemove={() => removeItem(item.id)}
                onMove={moveItem}
                onAnnounce={setAnnouncement}
                mediaNotes={confirmRemoveId === item.id ? noteCount(avisoKey(unit.clientId, item.id)) : 0}
                onCancelRemove={() => setConfirmRemoveId(null)}
              />
            ))}
          </div>
          <Button type="button" variant="ghost" onClick={addItem} className="h-11 self-start gap-1 px-2">
            <Plus className="w-4 h-4" />
            Adicionar aviso
          </Button>
        </div>
      </FormShell>
    );
  }
);

// --- Aviso reordenável ---

// Linha de um aviso: alça de reordenar (arrastar ou setas do teclado, como nos itens
// da liturgia), campo de texto e remover.
function SortableAvisoRow({
  item,
  index,
  count,
  formId,
  onChange,
  onRemove,
  onMove,
  onAnnounce,
  mediaNotes,
  onCancelRemove,
}: {
  item: { id: string; text: string };
  index: number;
  count: number;
  formId: string;
  onChange: (text: string) => void;
  onRemove: () => void;
  onMove: (from: number, to: number) => void;
  onAnnounce: (message: string) => void;
  /** Quando maior que 0, a linha pede confirmação: o aviso tem notas da Mídia. */
  mediaNotes: number;
  onCancelRemove: () => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const compact = useCompactDrawer() !== null;
  usePointerSort({
    kind: `aviso-${formId}`,
    itemRef: rowRef,
    handleRef,
    onMove: (from, to) => onMove(from.index, to.index),
  });

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const to = e.key === "ArrowUp" ? index - 1 : index + 1;
    if (to < 0 || to >= count) return;
    onMove(index, to);
    onAnnounce(`Aviso ${to + 1} de ${count}.`);
    // A linha pode ser remontada ao reordenar; devolve o foco para a alça.
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-aviso-handle="${item.id}"]`)?.focus();
    });
  }

  return (
    <>
    <div ref={rowRef} data-sort-item={`aviso-${formId}`} className="relative flex items-center">
      <div
        ref={handleRef}
        role="button"
        tabIndex={0}
        data-aviso-handle={item.id}
        // a gaveta não deve entender o arraste como "puxar para fechar"
        data-vaul-no-drag
        aria-label={`Reordenar o aviso ${index + 1}. Use as setas para cima e para baixo para mover.`}
        onKeyDown={handleKeyDown}
        className="grid h-11 w-8 shrink-0 cursor-grab place-items-center rounded-md text-muted-foreground touch-none active:cursor-grabbing focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <GripVertical className="w-5 h-5" />
      </div>
      <Input
        type="text"
        value={item.text}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`Aviso ${index + 1}`}
        aria-label={`Aviso ${index + 1}`}
        autoFocus={index === 0 && !compact}
        autoComplete="off"
        className="h-11 flex-1"
      />
      <button
        type="button"
        onClick={onRemove}
        className="cursor-pointer flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label={`Remover aviso ${index + 1}`}
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
    {mediaNotes > 0 && (
      <div
        role="alert"
        className="flex flex-col gap-2 rounded-lg border border-warning-border bg-warning-subtle px-3 py-2 text-sm text-warning-text"
      >
        <span>
          Este aviso tem {notesLabel(mediaNotes)}. Se remover, elas ficam em &ldquo;Removidos do Roteiro&rdquo; na aba Mídia.
        </span>
        <span className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onCancelRemove}>
            Cancelar
          </Button>
          <Button type="button" size="sm" variant="destructive" onClick={onRemove}>
            Remover mesmo assim
          </Button>
        </span>
      </div>
    )}
    </>
  );
}

// --- Música (espaço no template) ---

// No template Música não escolhe uma música: é um espaço com título opcional
// ("Música de abertura") e duração, que o culto preenche depois.
export const SongSlotForm = forwardRef<UnitFormHandle, UnitFormBaseProps>(
  function SongSlotForm({ unit, isNew, onUpdate, onDiscard, onDone }, ref) {
    const initialDuration = unit.durationMin != null ? String(unit.durationMin) : "";
    const [label, setLabel] = useState(unit.label ?? "");
    const [duration, setDuration] = useState(initialDuration);
    const [saved, setSaved] = useState(false);
    const mode = usePlanMode();

    useImperativeHandle(ref, () => ({
      discardIfBlank: () => {
        // Este formulário só existe no modelo — um espaço de música em
        // branco é o próprio propósito dele, nunca descarta sozinho.
        if (!isNew || saved || mode === "template") return;
        if (!label.trim() && duration === initialDuration) onDiscard();
      },
    }));

    function buildChanges(): Partial<ClientServiceUnit> {
      return { label: label.trim() || null, durationMin: parseDuration(duration) };
    }

    const commit = useLiveCommit(buildChanges, onUpdate);

    function handleSave() {
      setSaved(true);
      commit();
      onDone();
    }

    return (
      <FormShell onSubmit={handleSave}>
        <TextField
          label="Título (opcional)"
          value={label}
          onChange={setLabel}
          placeholder="Ex: Música de abertura"
          autoFocus
        />
        <DurationField value={duration} onChange={setDuration} />
        <p className="text-sm text-muted-foreground">
          No modelo a música é só um espaço. Quem montar o culto escolhe a música e o arranjo.
        </p>
      </FormShell>
    );
  }
);
