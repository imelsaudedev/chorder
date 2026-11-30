import { useSongConfig } from "@/components/config/SongConfig";
import { Button } from "@/components/ui/button";
import { SEGMENT_ITEM, SEGMENT_ON, SEGMENT_PILL, SEGMENT_TRACK } from "@/components/ui/segmented";
import { SlidingIndicator, useSlidingIndicator } from "@/components/ui/sliding-indicator";
import { cn } from "@/lib/utils";
import { SLIDE_MS } from "@/hooks/useAfterSlide";
import { Dispatch, SetStateAction, useEffect, useRef, useState } from "react";
import {
  Accidental,
  currentRoot,
  formatKey,
  isAccidentalAllowed,
  isSameShift,
  NATURAL_NOTES,
  NaturalNote,
  shiftToRoot,
} from "./key-utils";

type KeyButtonSetProps = {
  originalKey: string;
  transpose: number;
  setTranspose: Dispatch<SetStateAction<number>>;
  size?: "default" | "sm";
  /** Modo Palco: o tom muda quando a pílula chega (redesenhar a cifra antes a deixava parada). */
  applyAfterSlide?: boolean;
};

/**
 * Seletor de tom: uma linha com as sete notas (tocar = tom natural) e outra com ♭ e ♯ (tocar liga o
 * acidente sobre a nota escolhida; tocar de novo desliga). Escolhe a raiz do tom: o sufixo do tom
 * original (m, 9…) é mantido. O resultado vira um deslocamento em semitons sobre o tom original, que
 * é o que o resto do sistema guarda e usa.
 */
export default function KeyButtonSet({ originalKey, transpose, setTranspose, size = "default", applyAfterSlide = false }: KeyButtonSetProps) {
  const { enharmonicPreference, setEnharmonicPreference } = useSongConfig();

  // Trocar o tom por outro caminho (ex.: "Voltar ao do culto") limpa a preferência de grafia; as trocas
  // feitas aqui já definem a sua. Sem este marcador, o efeito apagaria a preferência recém-escolhida.
  const ownChange = useRef(false);
  useEffect(() => {
    if (ownChange.current) {
      ownChange.current = false;
      return;
    }
    setEnharmonicPreference(null);
  }, [transpose, originalKey, setEnharmonicPreference]);

  // A pílula anda até a nota (e entre ♭ e ♯) escolhida.
  const notes = useSlidingIndicator('[aria-pressed="true"]');
  const accidentals = useSlidingIndicator('[aria-pressed="true"]');
  const appliedRoot = currentRoot(originalKey, transpose, enharmonicPreference);
  // Escolha já marcada na tela, ainda não aplicada.
  const [pending, setPending] = useState<{ letter: NaturalNote; accidental: Accidental } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const root = appliedRoot && pending ? { ...appliedRoot, ...pending } : appliedRoot;
  if (!root) return null;

  function choose(letter: NaturalNote, accidental: Accidental) {
    if (!applyAfterSlide) return apply(letter, accidental);
    if (shiftToRoot(originalKey, letter, accidental) === null) return;
    setPending({ letter, accidental });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      apply(letter, accidental);
      setPending(null);
    }, SLIDE_MS);
  }

  function apply(letter: NaturalNote, accidental: Accidental) {
    const shift = shiftToRoot(originalKey, letter, accidental);
    if (shift === null) return;
    const preference = accidental === "#" ? "sharp" : accidental === "b" ? "flat" : null;
    // Mesmo tom (ex.: só mudou a grafia, C♯ → D♭): mantém o deslocamento que já existe.
    if (!isSameShift(shift, transpose)) {
      ownChange.current = true;
      setTranspose(shift);
    }
    setEnharmonicPreference(preference);
  }

  const buttonSize = size === "sm" ? "sm" : "default";
  const cell = size === "sm" ? "h-8 text-xs" : "h-9 text-sm";

  return (
    <div className="flex flex-col gap-2">
      <div ref={notes.ref} role="group" aria-label="Nota do tom" className={cn("relative flex", SEGMENT_TRACK)}>
        <SlidingIndicator box={notes.box} className={SEGMENT_PILL} />
        {NATURAL_NOTES.map((letter) => {
          const highlighted = root.letter === letter;
          return (
            <Button
              key={letter}
              type="button"
              variant="ghost"
              size={buttonSize}
              aria-pressed={highlighted}
              aria-label={`Nota ${letter}`}
              onClick={() => choose(letter, "")}
              className={cn(SEGMENT_ITEM, "min-w-8 flex-1 px-0 font-semibold", highlighted && (notes.box ? "hover:bg-transparent" : SEGMENT_ON), "relative", cell)}
            >
              {letter}
            </Button>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        <div ref={accidentals.ref} role="group" aria-label="Acidente" className={cn("relative flex", SEGMENT_TRACK)}>
          <SlidingIndicator box={accidentals.box} className={SEGMENT_PILL} />
          {([
            { accidental: "b", glyph: "♭", label: "Bemol" },
            { accidental: "#", glyph: "♯", label: "Sustenido" },
          ] as const).map(({ accidental, glyph, label }) => {
            const active = root.accidental === accidental;
            return (
              <Button
                key={accidental}
                type="button"
                variant="ghost"
                size={buttonSize}
                aria-pressed={active}
                aria-label={label}
                disabled={!active && !isAccidentalAllowed(root.letter, accidental)}
                onClick={() => choose(root.letter, active ? "" : accidental)}
                className={cn(SEGMENT_ITEM, size === "sm" ? "w-8" : "w-9", "px-0 text-base font-semibold", active && (accidentals.box ? "hover:bg-transparent" : SEGMENT_ON), "relative", cell)}
              >
                {glyph}
              </Button>
            );
          })}
        </div>
        {/* O tom atual já aparece no botão que abre o seletor: aqui só para leitor de tela. */}
        <span className="sr-only" aria-live="polite" data-testid="key-readout">
          {formatKey(root)}
        </span>
      </div>
    </div>
  );
}
