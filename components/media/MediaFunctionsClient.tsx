"use client";

import Tag from "@/components/common/Tag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MEDIA_FUNCTION_PALETTE } from "@/lib/media-palette";
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import FunctionDialog, { FunctionFormValues, MediaFunctionRow } from "./FunctionDialog";

type Props = { initialFunctions: MediaFunctionRow[] };

export default function MediaFunctionsClient({ initialFunctions }: Props) {
  const [items, setItems] = useState(initialFunctions);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<MediaFunctionRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const res = await fetch("/api/media-functions");
    if (res.ok) setItems(await res.json());
  }

  async function create() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/media-functions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color: MEDIA_FUNCTION_PALETTE[items.length % MEDIA_FUNCTION_PALETTE.length] }),
    });
    if (!res.ok) setError((await res.json().catch(() => null))?.error ?? "Não foi possível adicionar.");
    else {
      setNewName("");
      await reload();
    }
    setBusy(false);
  }

  async function save(id: number, values: FunctionFormValues): Promise<string | null> {
    const res = await fetch(`/api/media-functions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    if (!res.ok) return (await res.json().catch(() => null))?.error ?? "Não foi possível salvar.";
    await reload();
    return null;
  }

  async function remove(fn: MediaFunctionRow) {
    setError(null);
    const res = await fetch(`/api/media-functions/${fn.id}`, { method: "DELETE" });
    if (!res.ok) {
      const message = (await res.json().catch(() => null))?.error;
      setError(res.status === 409 ? `“${fn.name}” está em uso em alguma liturgia e não pode ser removida.` : message ?? "Não foi possível remover.");
    } else await reload();
  }

  async function move(id: number, direction: "up" | "down") {
    const idx = items.findIndex((f) => f.id === id);
    const to = direction === "up" ? idx - 1 : idx + 1;
    if (idx === -1 || to < 0 || to >= items.length) return;
    const next = [...items];
    [next[idx], next[to]] = [next[to], next[idx]];
    setItems(next);
    const res = await fetch("/api/media-functions/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: next.map((f) => f.id) }),
    });
    if (!res.ok) {
      setError("Não foi possível salvar a nova ordem.");
      await reload();
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        As funções organizam as notas da equipe de mídia no roteiro. Uma função em uso não pode ser removida.
      </p>

      <ul className="divide-y rounded-lg border bg-card">
        {items.map((fn, i) => (
          <li key={fn.id} className="flex items-center gap-2 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Tag label={fn.name} color={fn.color} size="sm" />
              {fn.usesColors && <span className="text-xs text-muted-foreground">usa cores</span>}
              {fn.preferred.length > 0 && (
                <span className="min-w-0 truncate text-xs text-muted-foreground">
                  {fn.preferred.map((p) => p.name).join(", ")}
                </span>
              )}
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={`Subir ${fn.name}`} disabled={i === 0} onClick={() => move(fn.id, "up")}>
              <ChevronUp className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label={`Descer ${fn.name}`} disabled={i === items.length - 1} onClick={() => move(fn.id, "down")}>
              <ChevronDown className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label={`Editar ${fn.name}`} onClick={() => setEditing(fn)}>
              <Pencil className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${fn.name}`} onClick={() => remove(fn)}>
              <Trash2 className="size-4" />
            </Button>
          </li>
        ))}
        {items.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">Nenhuma função ainda.</li>}
      </ul>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <Input value={newName} maxLength={40} placeholder="Nova função" aria-label="Nome da nova função" onChange={(e) => setNewName(e.target.value)} />
        <Button type="submit" variant="soft" disabled={busy || !newName.trim()}>
          <Plus className="size-4" /> Adicionar
        </Button>
      </form>

      {error && <p role="alert" className="text-sm text-danger-text">{error}</p>}

      {editing && (
        <FunctionDialog
          key={editing.id}
          fn={editing}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          onSave={(values) => save(editing.id, values)}
        />
      )}
    </div>
  );
}
