import BackLink from "@/components/common/BackLink";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslations } from "next-intl";

export default function ServiceHeaderSkeleton() {
  const t = useTranslations("Messages");

  return (
    <div className="flex flex-col px-page pt-4 pb-[var(--space-title-bottom)] sm:pt-5">
      <div className="mb-1.5 flex h-9 items-center sm:mb-2">
        <BackLink href="/services" text={t("services")} />
      </div>
      <Skeleton className="h-8 w-72 max-w-full bg-muted/40 sm:h-9 lg:h-11" />
      <Skeleton className="mt-2 h-5 w-48 bg-muted/30" />
      <Skeleton className="mt-1 h-5 w-64 max-w-full bg-muted/30" />
    </div>
  );
}
