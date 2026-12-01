"use client";

import LeaderAvatars, { type LeaderPerson } from "@/components/service/LeaderAvatars";
import { cn } from "@/lib/utils";
import { Calendar } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFitsOneLine } from "./useFitsOneLine";

type ServiceMetaLinesProps = {
  /** Data já formatada (a edição acrescenta a hora). */
  date: string;
  leader: string | null;
  /** Quem conduz, para as fotos. Liturgia antiga, só com o texto, vem vazio. */
  leaderPeople?: LeaderPerson[];
  /** Liturgia pessoal diz "Conduzido por". */
  hosted?: boolean;
  preacher: string | null;
  preacherPeople?: LeaderPerson[];
};

/**
 * Data, quem dirige e quem prega: o mesmo bloco no cabeçalho da consulta e no da edição. No celular, uma
 * embaixo da outra. Do tablet em diante, numa linha só quando as três cabem (nunca 2 + 1).
 */
export default function ServiceMetaLines({
  date,
  leader,
  leaderPeople = [],
  hosted = false,
  preacher,
  preacherPeople = [],
}: ServiceMetaLinesProps) {
  const t = useTranslations("Service");
  const [ref, oneLine] = useFitsOneLine<HTMLDivElement>();

  return (
    <div
      ref={ref}
      data-layout={oneLine ? "line" : "stack"}
      className={cn(
        // No celular (abaixo de 640px) é sempre uma por linha, mesmo que coubesse.
        "flex flex-col items-start gap-1 text-sm leading-5 text-muted-foreground sm:text-base sm:leading-6",
        oneLine && "sm:flex-row sm:gap-4"
      )}
    >
      <Line
        mark={
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted/30" aria-hidden="true">
            <Calendar className="size-3" />
          </span>
        }
      >
        {date}
      </Line>
      {leader && (
        <Line mark={leaderPeople.length > 0 && <LeaderAvatars people={leaderPeople} />}>
          {hosted ? t("hostedBy") : t("ledBy")} <span className="font-medium text-foreground">{leader}</span>
        </Line>
      )}
      {preacher && (
        <Line mark={preacherPeople.length > 0 && <LeaderAvatars people={preacherPeople} />}>
          {t("preachedBy")} <span className="font-medium text-foreground">{preacher}</span>
        </Line>
      )}
    </div>
  );
}

function Line({ mark, children }: { mark: React.ReactNode; children: React.ReactNode }) {
  return (
    // `w-max max-w-full`: a largura do item é a do texto, para dar para medir se tudo cabe numa linha.
    <div className="flex w-max max-w-full shrink-0 items-start gap-2">
      {/* A marca (20px) fica centrada na primeira linha, mesmo que o texto quebre. */}
      {mark && <span className="flex h-5 shrink-0 items-center sm:h-6">{mark}</span>}
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}
