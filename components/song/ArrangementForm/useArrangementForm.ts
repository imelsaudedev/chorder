import { withUnitUids } from "@/lib/song-unit-uid";
import { ClientArrangement } from "@/prisma/models";
import { ArrangementSchema, arrangementSchema } from "@/schemas/arrangement";
import { zodResolver } from "@hookform/resolvers/zod";
import { UseFormProps } from "react-hook-form";

export function initForm(
  arrangement: ClientArrangement | null
): UseFormProps<ArrangementSchema> {
  return {
    mode: "onChange" as const,
    resolver: zodResolver(arrangementSchema),
    defaultValues: defaultArrangementValues(arrangement),
  };
}

export function defaultArrangementValues(
  arrangement: ClientArrangement | null
) {
  return {
    id: arrangement?.id,
    name: arrangement?.name ?? "",
    songId: arrangement?.songId,
    originalArrangementId: arrangement?.originalArrangementId ?? null,
    key: arrangement?.key ?? "C",
    youtubeUrl: arrangement?.youtubeUrl ?? "",
    audios: arrangement?.audios ?? [],
    isDefault: arrangement?.songId ? arrangement.isDefault : true,
    isDeleted: false,
    isServiceArrangement: arrangement?.isServiceArrangement ?? false,
    song: {
      id: arrangement?.songId,
      slug: arrangement?.song?.slug ?? "",
      lyrics: arrangement?.song?.lyrics ?? "",
      title: arrangement?.song?.title ?? "",
      artist: arrangement?.song?.artist ?? "",
      isDeleted: false,
    },
    // Já com uid em cada bloco (e nenhum repetido) desde o início: assim o formulário não nasce "alterado".
    units: withUnitUids(arrangement?.units),
  } satisfies ClientArrangement;
}
