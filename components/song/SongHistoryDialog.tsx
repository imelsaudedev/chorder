"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SongRevisionDiff } from "@/lib/song-revision-diff";
import { cn } from "@/lib/utils";
import { History, Loader2, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { mutate } from "swr";

type RevisionListItem = {
  id: number;
  version: number;
  source: "WEB" | "MCP" | "RESTORE";
  action: string;
  summary: string | null;
  authorId: string | null;
  authorName: string | null;
  createdAt: string;
};

type RevisionDetailResponse = {
  revision: RevisionListItem;
  previousVersion: number | null;
  diffFromPrevious: SongRevisionDiff;
  diffAgainstCurrent: SongRevisionDiff | null;
  tagNames: Record<number, string>;
};

interface SongHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  songSlug: string;
  songTitle: string;
}

function formatDateTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function SongHistoryDialog({
  open,
  onOpenChange,
  songSlug,
  songTitle,
}: SongHistoryDialogProps) {
  const t = useTranslations("SongHistory");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [revisions, setRevisions] = useState<RevisionListItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<RevisionDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [compareMode, setCompareMode] = useState<"previous" | "current">(
    "previous"
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const loadRevisions = useCallback(
    async (opts?: { selectLatest?: boolean }) => {
      setLoadingList(true);
      try {
        const res = await fetch(
          `/api/songs/${encodeURIComponent(songSlug)}/revisions`
        );
        if (!res.ok) throw new Error("Failed");
        const data: { revisions: RevisionListItem[] } = await res.json();
        setRevisions(data.revisions);
        setSelectedId((prev) =>
          !opts?.selectLatest &&
          prev &&
          data.revisions.some((r) => r.id === prev)
            ? prev
            : (data.revisions[0]?.id ?? null)
        );
      } catch {
        toast.error(t("loadError"));
      } finally {
        setLoadingList(false);
      }
    },
    [songSlug, t]
  );

  useEffect(() => {
    if (!open) return;
    void loadRevisions();
  }, [open, loadRevisions]);

  useEffect(() => {
    if (!open || !selectedId) {
      setDetail(null);
      return;
    }

    const controller = new AbortController();
    setLoadingDetail(true);
    fetch(
      `/api/songs/${encodeURIComponent(songSlug)}/revisions/${selectedId}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!res.ok) throw new Error("Failed");
        return res.json() as Promise<RevisionDetailResponse>;
      })
      .then((data) => {
        setDetail(data);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.error(t("loadError"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingDetail(false);
        }
      });

    return () => controller.abort();
  }, [open, selectedId, songSlug, t]);

  const getActionLabel = (rev: RevisionListItem): string => {
    switch (rev.action) {
      case "initial":
        return t("actionInitial");
      case "create":
        return t("actionCreate");
      case "edit_info":
        return t("actionEditInfo");
      case "edit_arrangement":
        return rev.summary
          ? t("actionEditArrangementNamed", { name: rev.summary })
          : t("actionEditArrangement");
      case "add_arrangement":
        return t("actionAddArrangement");
      case "duplicate_arrangement":
        return t("actionDuplicateArrangement");
      case "delete_arrangement":
        return t("actionDeleteArrangement");
      case "set_default_arrangement":
        return t("actionSetDefault");
      case "move_arrangement_out":
        return t("actionMoveOut");
      case "move_arrangement_in":
        return t("actionMoveIn");
      case "batch_tags":
        return t("actionBatchTags");
      case "restore":
        return rev.summary
          ? t("actionRestoreFrom", { version: rev.summary })
          : t("actionRestore");
      case "pre_restore":
        return t("actionPreRestore");
      default:
        return rev.action;
    }
  };

  const handleRestore = async () => {
    if (!detail || restoring) return;
    setRestoring(true);
    try {
      const res = await fetch(
        `/api/songs/${encodeURIComponent(songSlug)}/revisions/${detail.revision.id}/restore`,
        { method: "POST" }
      );
      if (!res.ok) throw new Error("Failed");
      const data: {
        activeArrangementIds?: number[];
      } = await res.json();
      toast.success(
        t("restoreSuccess", { version: detail.revision.version })
      );
      setConfirmOpen(false);

      const currentArrParam = searchParams.get("arrangement");
      const currentArrId = currentArrParam
        ? parseInt(currentArrParam, 10)
        : null;
      if (
        currentArrId !== null &&
        !Number.isNaN(currentArrId) &&
        Array.isArray(data.activeArrangementIds) &&
        !data.activeArrangementIds.includes(currentArrId)
      ) {
        router.replace(`/songs/${songSlug}`);
      }
      router.refresh();

      await mutate(
        (key: unknown) =>
          Array.isArray(key) &&
          typeof key[0] === "string" &&
          key[0].includes(`/api/songs/${songSlug}`)
      );
      await loadRevisions({ selectLatest: true });
    } catch {
      toast.error(t("restoreError"));
    } finally {
      setRestoring(false);
    }
  };

  const activeDiff =
    compareMode === "current"
      ? detail?.diffAgainstCurrent ?? detail?.diffFromPrevious ?? null
      : detail?.diffFromPrevious ?? null;

  const isIdenticalToCurrent =
    detail?.diffAgainstCurrent !== null &&
    detail?.diffAgainstCurrent?.hasChanges === false;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl w-[95vw] max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-border shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-muted-foreground" />
              {t("title")}
            </DialogTitle>
            <DialogDescription className="truncate">
              {songTitle}
            </DialogDescription>
          </DialogHeader>

          {loadingList && revisions.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t("loading")}
            </div>
          ) : revisions.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-1.5">
              <p className="text-sm font-medium text-foreground">
                {t("emptyTitle")}
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {t("emptyDescription")}
              </p>
            </div>
          ) : (
            <div className="flex-1 min-h-0 grid md:grid-cols-[17rem_minmax(0,1fr)] overflow-hidden">
              {/* Revisions list */}
              <div className="border-b md:border-b-0 md:border-r border-border overflow-y-auto max-h-48 md:max-h-none divide-y divide-border/60">
                {revisions.map((rev, idx) => {
                  const isSelected = rev.id === selectedId;
                  const isLatest = idx === 0;
                  return (
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => setSelectedId(rev.id)}
                      className={cn(
                        "w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer space-y-1",
                        isSelected
                          ? "bg-secondary/10"
                          : "hover:bg-surface-subtle/70"
                      )}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[11px] font-mono font-semibold text-foreground">
                          v{rev.version}
                        </span>
                        {isLatest && (
                          <span className="rounded-full bg-secondary/15 px-1.5 py-0.5 text-[10px] font-medium text-secondary">
                            {t("currentBadge")}
                          </span>
                        )}
                        {rev.source === "MCP" && (
                          <span className="rounded-full bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-600 dark:text-purple-400">
                            MCP
                          </span>
                        )}
                        {rev.source === "RESTORE" && (
                          <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                            {t("restoredBadge")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-foreground leading-snug">
                        {getActionLabel(rev)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {rev.authorName || t("systemAuthor")} ·{" "}
                        {formatDateTime(rev.createdAt, locale)}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Detail & diff pane */}
              <div className="flex flex-col min-h-0 overflow-hidden">
                {loadingDetail || !detail ? (
                  <div className="flex-1 flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("loading")}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-surface-subtle/40 shrink-0">
                      <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setCompareMode("previous")}
                          className={cn(
                            "rounded px-2.5 py-1 transition-colors cursor-pointer",
                            compareMode === "previous"
                              ? "bg-secondary/15 font-medium text-secondary"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {detail.previousVersion
                            ? t("comparePrevious", {
                                version: detail.previousVersion,
                              })
                            : t("initialSnapshot")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompareMode("current")}
                          className={cn(
                            "rounded px-2.5 py-1 transition-colors cursor-pointer",
                            compareMode === "current"
                              ? "bg-secondary/15 font-medium text-secondary"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {t("compareCurrent")}
                        </button>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isIdenticalToCurrent || restoring}
                        onClick={() => setConfirmOpen(true)}
                        className="h-8 text-xs"
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        {t("restoreButton")}
                      </Button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {activeDiff && !activeDiff.hasChanges && (
                        <p className="text-xs text-muted-foreground py-4 text-center">
                          {compareMode === "current"
                            ? t("noDiffFromCurrent")
                            : t("noDiffFromPrevious")}
                        </p>
                      )}

                      {/* Metadata changes */}
                      {activeDiff && activeDiff.metadataChanges.length > 0 && (
                        <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            {t("metadataSection")}
                          </p>
                          {activeDiff.metadataChanges.map((change) => (
                            <div
                              key={change.field}
                              className="text-xs space-y-0.5"
                            >
                              <span className="font-medium text-muted-foreground">
                                {change.field === "title"
                                  ? t("fieldTitle")
                                  : t("fieldArtist")}
                                :{" "}
                              </span>
                              {change.before && (
                                <span className="line-through text-red-600 dark:text-red-400 mr-1.5">
                                  {change.before}
                                </span>
                              )}
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                {change.after || "—"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Tag changes */}
                      {activeDiff &&
                        (activeDiff.tagsAdded.length > 0 ||
                          activeDiff.tagsRemoved.length > 0) && (
                          <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              {t("tagsSection")}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {activeDiff.tagsAdded.map((id) => (
                                <span
                                  key={`add-${id}`}
                                  className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-700 dark:text-emerald-300"
                                >
                                  + {detail.tagNames[id] ?? `#${id}`}
                                </span>
                              ))}
                              {activeDiff.tagsRemoved.map((id) => (
                                <span
                                  key={`rem-${id}`}
                                  className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] text-red-700 dark:text-red-300 line-through"
                                >
                                  - {detail.tagNames[id] ?? `#${id}`}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Arrangement diffs */}
                      {activeDiff?.arrangementDiffs.map((arrDiff) => {
                        const showContent =
                          arrDiff.status !== "unchanged" ||
                          (!detail.previousVersion &&
                            compareMode === "previous");
                        if (!showContent) return null;

                        return (
                          <div
                            key={arrDiff.arrangementId}
                            className="rounded-lg border border-border bg-card overflow-hidden"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border bg-surface-subtle/40 text-xs">
                              <span className="font-medium text-foreground">
                                {arrDiff.label}
                              </span>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                                {arrDiff.keyBefore &&
                                arrDiff.keyAfter &&
                                arrDiff.keyBefore !== arrDiff.keyAfter ? (
                                  <span>
                                    {t("keyLabel")}:{" "}
                                    <span className="line-through text-red-600 dark:text-red-400">
                                      {arrDiff.keyBefore}
                                    </span>{" "}
                                    →{" "}
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      {arrDiff.keyAfter}
                                    </span>
                                  </span>
                                ) : (
                                  (arrDiff.keyAfter || arrDiff.keyBefore) && (
                                    <span>
                                      {t("keyLabel")}:{" "}
                                      {arrDiff.keyAfter || arrDiff.keyBefore}
                                    </span>
                                  )
                                )}
                                {arrDiff.status !== "unchanged" && (
                                  <span
                                    className={cn(
                                      "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                                      arrDiff.status === "added" &&
                                        "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                                      arrDiff.status === "removed" &&
                                        "bg-red-500/15 text-red-700 dark:text-red-300",
                                      arrDiff.status === "modified" &&
                                        "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                                    )}
                                  >
                                    {t(`status_${arrDiff.status}`)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <pre className="p-3 text-[11px] leading-relaxed font-mono overflow-x-auto whitespace-pre-wrap break-words">
                              {arrDiff.lineDiff.map((line, i) => (
                                <div
                                  key={i}
                                  className={cn(
                                    "px-1.5 -mx-1.5 rounded-xs",
                                    line.type === "add" &&
                                      "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
                                    line.type === "remove" &&
                                      "bg-red-500/15 text-red-800 dark:text-red-200",
                                    line.type === "equal" &&
                                      "text-muted-foreground"
                                  )}
                                >
                                  <span className="inline-block w-3.5 select-none opacity-70">
                                    {line.type === "add"
                                      ? "+"
                                      : line.type === "remove"
                                        ? "-"
                                        : " "}
                                  </span>
                                  {line.text || " "}
                                </div>
                              ))}
                            </pre>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmRestoreTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmRestoreDescription", {
                version: detail?.revision.version ?? 0,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoring}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={restoring}
              onClick={(e) => {
                e.preventDefault();
                void handleRestore();
              }}
            >
              {restoring ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : null}
              {t("confirmRestoreAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
