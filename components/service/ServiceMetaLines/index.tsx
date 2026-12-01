import LeaderAvatars, { type LeaderPerson } from "@/components/service/LeaderAvatars";
import { Calendar } from "lucide-react";
import { useTranslations } from "next-intl";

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

/** Data, quem dirige e quem prega: o mesmo bloco no cabeçalho da consulta e no da edição. */
export default function ServiceMetaLines({
  date,
  leader,
  leaderPeople = [],
  hosted = false,
  preacher,
  preacherPeople = [],
}: ServiceMetaLinesProps) {
  const t = useTranslations("Service");

  return (
    <div className="flex flex-col gap-1 text-sm leading-5 text-muted-foreground sm:text-base sm:leading-6">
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
    <div className="flex items-start gap-2">
      {/* A marca (20px) fica centrada na primeira linha, mesmo que o texto quebre. */}
      {mark && <span className="flex h-5 shrink-0 items-center sm:h-6">{mark}</span>}
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}
