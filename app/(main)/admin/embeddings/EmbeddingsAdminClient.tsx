"use client";

import Text from "@/components/common/Text";
import { Button } from "@/components/ui/button";
import type {
  BackfillBatchResult,
  SongEmbeddingsStatus,
} from "@/lib/song-embeddings";
import { ArrowLeft, CheckCircle2, Loader2, Pause, Play, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

interface EmbeddingsAdminClientProps {
  initialStatus: SongEmbeddingsStatus;
}

const BATCH_SIZE = 15;

export default function EmbeddingsAdminClient({
  initialStatus,
}: EmbeddingsAdminClientProps) {
  const t = useTranslations("AdminEmbeddings");
  const [status, setStatus] = useState<SongEmbeddingsStatus>(initialStatus);
  const [isRunning, setIsRunning] = useState(false);
  const [sessionUpdated, setSessionUpdated] = useState(0);
  const [sessionFailed, setSessionFailed] = useState(0);
  const stopRequestedRef = useRef(false);

  const percent =
    status.totalSongs > 0
      ? Math.min(100, Math.round((status.indexedSongs / status.totalSongs) * 100))
      : 100;

  const handleStart = async () => {
    if (isRunning || !status.configured || status.pendingSongs === 0) return;

    stopRequestedRef.current = false;
    setIsRunning(true);
    setSessionUpdated(0);
    setSessionFailed(0);

    try {
      let remaining = status.pendingSongs;
      while (remaining > 0 && !stopRequestedRef.current) {
        const res = await fetch("/api/admin/songs/embeddings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchSize: BATCH_SIZE }),
        });

        if (!res.ok) {
          toast.error(t("runError"));
          break;
        }

        const data: BackfillBatchResult = await res.json();
        setStatus({
          configured: data.configured,
          model: data.model,
          totalSongs: data.totalSongs,
          indexedSongs: data.indexedSongs,
          pendingSongs: data.pendingSongs,
        });
        setSessionUpdated((prev) => prev + data.updated);
        setSessionFailed((prev) => prev + data.failed);

        remaining = data.pendingSongs;

        // Avoid infinite loop if a batch fails completely (e.g. rate limit)
        if (data.processed === 0 || (data.updated === 0 && data.failed > 0)) {
          if (data.failed > 0) {
            toast.error(t("partialError"));
          }
          break;
        }
      }

      if (remaining === 0 && !stopRequestedRef.current) {
        toast.success(t("completedToast"));
      }
    } catch {
      toast.error(t("runError"));
    } finally {
      setIsRunning(false);
    }
  };

  const handlePause = () => {
    stopRequestedRef.current = true;
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-12">
      <div>
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("backToUsers")}
        </Link>
      </div>

      <section className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-secondary" aria-hidden="true" />
              <Text variant="heading-md" as="h2">
                {t("cardTitle")}
              </Text>
            </div>
            <Text variant="caption" as="p">
              {t("cardDescription")}
            </Text>
          </div>
          <span className="rounded-md border border-border bg-surface-subtle px-2.5 py-1 text-xs font-mono text-muted-foreground shrink-0">
            {status.model}
          </span>
        </div>

        {!status.configured && (
          <div className="rounded-lg border border-warning-border bg-warning-subtle px-4 py-3 text-sm text-warning-text">
            {t("notConfigured")}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-foreground">
              {t("progressLabel", {
                indexed: status.indexedSongs,
                total: status.totalSongs,
              })}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {percent}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-secondary transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
          <Text variant="caption" size="xs" as="p">
            {status.pendingSongs === 0
              ? t("allIndexedHint")
              : t("pendingHint", { count: status.pendingSongs })}
          </Text>
        </div>

        {(sessionUpdated > 0 || sessionFailed > 0) && (
          <Text variant="caption" size="xs" as="p">
            {t("sessionSummary", {
              updated: sessionUpdated,
              failed: sessionFailed,
            })}
          </Text>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {status.pendingSongs === 0 ? (
            <div className="inline-flex items-center gap-2 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {t("upToDate")}
            </div>
          ) : isRunning ? (
            <Button type="button" variant="outline" onClick={handlePause}>
              <Pause className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("pause")}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!status.configured}
              onClick={handleStart}
            >
              <Play className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("startBackfill")}
            </Button>
          )}

          {isRunning && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {t("running")}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
