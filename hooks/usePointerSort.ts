import { useEffect, useRef } from "react";

/**
 * Reordenar arrastando pela alça, com eventos de ponteiro (mouse, dedo e caneta).
 * O arrastar nativo do HTML não responde a toque e quase não dá retorno: aqui o
 * próprio item acompanha o ponteiro e uma linha azul mostra onde ele vai cair.
 *
 * Marcação esperada no DOM, com o mesmo `kind`:
 * - `data-sort-item={kind}` em cada item (o elemento passado em `itemRef`);
 * - `data-sort-list={kind}` em cada lista que aceita itens (pode haver várias,
 *   ex.: uma por seção; uma lista vazia também aceita).
 *
 * `onMove` recebe os índices já ajustados para "tirar e inserir".
 *
 * `wholeItem`: sem alça, o item inteiro arrasta (passe o próprio item em `handleRef`).
 * Com mouse, começa depois de alguns pixels; um clique parado continua sendo clique.
 * No toque, só depois de segurar parado (`LONG_PRESS_MS`): mexer antes disso é rolar
 * a página. Botões, links e campos dentro do item não começam arrasto, e o clique que
 * viria logo depois de soltar é engolido (não marca nada por acidente). Um toque que começa num item
 * arrastável aninhado (ex.: uma tarefa dentro do cartão) é dele, não do item de fora.
 *
 * `grid`: itens numa grade (linhas e colunas), só dentro da própria lista. O item acompanha o ponteiro nos dois
 * eixos; o lugar de soltar é antes do item que está à frente do ponteiro (mais abaixo, ou na mesma linha e à
 * direita do meio dele), marcado por uma barra vertical.
 */
type Position = { list: number; index: number };

type UsePointerSortOptions = {
  kind: string;
  itemRef: React.RefObject<HTMLElement | null>;
  handleRef: React.RefObject<HTMLElement | null>;
  onMove: (from: Position, to: Position) => void;
  wholeItem?: boolean;
  grid?: boolean;
};

// Distância antes de começar a arrastar: um toque parado na alça não move nada.
const START_DISTANCE = 4;
// Faixa nas bordas da área rolável que rola a lista, e o passo máximo por quadro.
const SCROLL_EDGE = 64;
const SCROLL_STEP = 14;
// Item inteiro, no toque: segurar parado por este tempo (e sem passar de TOUCH_SLOP) arma o arrasto.
const LONG_PRESS_MS = 350;
const TOUCH_SLOP = 8;
const INTERACTIVE = 'button, a, input, textarea, select, label, [role="checkbox"], [role="button"], [data-no-drag]';

function scrollParentOf(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

export function usePointerSort({ kind, itemRef, handleRef, onMove, wholeItem = false, grid = false }: UsePointerSortOptions) {
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  useEffect(() => {
    const handle = handleRef.current;
    if (!handle) return;
    let cleanup: (() => void) | null = null;

    const lists = () => Array.from(document.querySelectorAll<HTMLElement>(`[data-sort-list="${kind}"]`));
    const itemsOf = (list: HTMLElement) =>
      Array.from(list.querySelectorAll<HTMLElement>(`[data-sort-item="${kind}"]`));

    function onPointerDown(e: PointerEvent) {
      const item = itemRef.current;
      if (!item || e.button !== 0 || cleanup) return;
      const touchLike = e.pointerType === "touch" || e.pointerType === "pen";
      if (wholeItem) {
        // Botões e campos do item fazem o que fazem; não começam arrasto.
        const hit = e.target as Element | null;
        if (hit?.closest(INTERACTIVE)) return;
        // Um item arrastável dentro deste (ex.: tarefa no cartão) cuida do próprio arrasto.
        if (hit?.closest("[data-sort-item]") !== item) return;
      } else {
        e.preventDefault(); // sem seleção de texto nem rolagem a partir da alça
      }
      const startX = e.clientX;
      let pressTimer = 0;
      // No toque, depois de armado, a página para de rolar enquanto o dedo arrasta.
      const blockTouchScroll = (ev: TouchEvent) => ev.preventDefault();
      const blockContextMenu = (ev: Event) => ev.preventDefault();

      const pointerId = e.pointerId;
      const startY = e.clientY;
      const grab = startY - item.getBoundingClientRect().top;
      const grabX = startX - item.getBoundingClientRect().left;
      let y = startY;
      let x = startX;
      let offset = 0;
      let offsetX = 0;
      let dragging = false;
      let target: Position | null = null;
      let from: Position | null = null;
      let line: HTMLDivElement | null = null;
      let scroller: HTMLElement | null = null;
      let frame = 0;
      const previousStyle = item.getAttribute("style");

      function start() {
        const list = item!.closest<HTMLElement>(`[data-sort-list="${kind}"]`);
        if (!list) return false;
        from = { list: lists().indexOf(list), index: itemsOf(list).indexOf(item!) };
        scroller = scrollParentOf(item!);
        Object.assign(item!.style, {
          position: "relative",
          zIndex: "30",
          borderRadius: "8px",
          background: "var(--background)",
          boxShadow: "0 10px 28px rgb(0 0 0 / 0.22)",
          outline: "2px solid var(--secondary)",
        });
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
        line = document.createElement("div");
        line.dataset.sortLine = kind;
        Object.assign(line.style, {
          position: "fixed",
          height: "4px",
          borderRadius: "4px",
          background: "var(--secondary)",
          zIndex: "60",
          pointerEvents: "none",
        });
        // dentro da gaveta, a linha precisa ficar na própria camada do diálogo
        (item!.closest('[role="dialog"]') ?? document.body).appendChild(line);
        frame = requestAnimationFrame(autoScroll);
        return true;
      }

      function updateGrid() {
        // O item acompanha o ponteiro nos dois eixos, mesmo que a página se mova embaixo dele.
        const own = item!.getBoundingClientRect();
        offset = y - grab - (own.top - offset);
        offsetX = x - grabX - (own.left - offsetX);
        item!.style.transform = `translate(${offsetX}px, ${offset}px)`;
        if (!from) return;
        const list = lists()[from.list];
        if (!list) return;
        const rects = itemsOf(list).map((el) => {
          const r = el.getBoundingClientRect();
          const dy = el === item ? offset : 0;
          const dx = el === item ? offsetX : 0;
          return { top: r.top - dy, bottom: r.bottom - dy, left: r.left - dx, right: r.right - dx };
        });
        let gap = rects.findIndex((r) => y < r.top || (y <= r.bottom && x < (r.left + r.right) / 2));
        if (gap === -1) gap = rects.length;
        target = { list: from.list, index: from.index < gap ? gap - 1 : gap };
        const ref = rects[gap] ?? rects[rects.length - 1];
        if (!ref) return;
        Object.assign(line!.style, { top: "0px", left: "0px" });
        const origin = line!.getBoundingClientRect();
        Object.assign(line!.style, {
          top: `${ref.top - origin.top}px`,
          left: `${(gap < rects.length ? ref.left - 6 : ref.right + 2) - origin.left}px`,
          width: "4px",
          height: `${ref.bottom - ref.top}px`,
        });
      }

      function update() {
        if (grid) return updateGrid();
        // O item acompanha o ponteiro, mesmo que a página se mova embaixo dele.
        const base = item!.getBoundingClientRect().top - offset;
        offset = y - grab - base;
        item!.style.transform = `translateY(${offset}px)`;

        const all = lists();
        if (all.length === 0 || !from) return;
        // Lista sob o ponteiro, ou a mais próxima.
        const distance = (el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          const shift = el === item ? offset : 0;
          return Math.max(r.top - shift - y, y - (r.bottom - shift), 0);
        };
        const listIndex = all.reduce((best, el, i) => (distance(el) < distance(all[best]) ? i : best), 0);
        const items = itemsOf(all[listIndex]);
        const rects = items.map((el) => {
          const r = el.getBoundingClientRect();
          const shift = el === item ? offset : 0;
          return { top: r.top - shift, bottom: r.bottom - shift, left: r.left, width: r.width };
        });
        let gap = rects.findIndex((r) => y < (r.top + r.bottom) / 2);
        if (gap === -1) gap = rects.length;
        const sameList = listIndex === from.list;
        target = { list: listIndex, index: sameList && from.index < gap ? gap - 1 : gap };

        const listRect = all[listIndex].getBoundingClientRect();
        const ref = rects[gap] ?? rects[rects.length - 1];
        const top = ref ? (gap < rects.length ? ref.top - 6 : ref.bottom + 2) : listRect.bottom - 8;
        // `position: fixed` dentro da gaveta (que tem transform) conta a partir dela.
        Object.assign(line!.style, { top: "0px", left: "0px" });
        const origin = line!.getBoundingClientRect();
        const own = item!.getBoundingClientRect();
        Object.assign(line!.style, {
          top: `${top - origin.top}px`,
          left: `${(ref?.left ?? own.left) - origin.left}px`,
          width: `${ref?.width ?? own.width}px`,
        });
      }

      function autoScroll() {
        if (scroller) {
          const r = scroller.getBoundingClientRect();
          const above = r.top + SCROLL_EDGE - y;
          const below = y - (r.bottom - SCROLL_EDGE);
          const speed = above > 0 ? -above : below > 0 ? below : 0;
          if (speed) {
            const before = scroller.scrollTop;
            scroller.scrollTop += Math.max(-1, Math.min(1, speed / SCROLL_EDGE)) * SCROLL_STEP;
            if (scroller.scrollTop !== before) update();
          }
        }
        frame = requestAnimationFrame(autoScroll);
      }

      function finish(drop: boolean) {
        window.clearTimeout(pressTimer);
        window.removeEventListener("touchmove", blockTouchScroll);
        window.removeEventListener("contextmenu", blockContextMenu, true);
        if (wholeItem && dragging) {
          // O clique que o navegador manda ao soltar não deve marcar nem abrir nada.
          const swallow = (ev: MouseEvent) => {
            ev.stopPropagation();
            ev.preventDefault();
          };
          window.addEventListener("click", swallow, { capture: true, once: true });
          window.setTimeout(() => window.removeEventListener("click", swallow, true), 400);
        }
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        window.removeEventListener("keydown", onKeyDown, true);
        cancelAnimationFrame(frame);
        line?.remove();
        if (dragging) {
          if (previousStyle === null) item!.removeAttribute("style");
          else item!.setAttribute("style", previousStyle);
          document.body.style.userSelect = "";
          document.body.style.cursor = "";
        }
        cleanup = null;
        if (drop && from && target && (from.list !== target.list || from.index !== target.index)) {
          onMoveRef.current(from, target);
        }
      }

      function onPointerMove(ev: PointerEvent) {
        if (ev.pointerId !== pointerId) return;
        y = ev.clientY;
        x = ev.clientX;
        if (!dragging) {
          if (wholeItem && touchLike) {
            // Ainda não armou: mexer o dedo é rolar a página, então desiste.
            if (Math.hypot(ev.clientX - startX, y - startY) > TOUCH_SLOP) finish(false);
            return;
          }
          if ((grid ? Math.hypot(x - startX, y - startY) : Math.abs(y - startY)) < START_DISTANCE) return;
          if (!start()) return finish(false);
          dragging = true;
        }
        update();
      }
      function onPointerUp(ev: PointerEvent) {
        if (ev.pointerId === pointerId) finish(dragging);
      }
      function onPointerCancel(ev: PointerEvent) {
        if (ev.pointerId === pointerId) finish(false);
      }
      function onKeyDown(ev: KeyboardEvent) {
        if (ev.key !== "Escape" || !dragging) return;
        ev.preventDefault();
        ev.stopPropagation(); // Escape cancela o arrasto, não fecha a gaveta
        finish(false);
      }

      cleanup = () => finish(false);
      if (wholeItem && touchLike) {
        pressTimer = window.setTimeout(() => {
          window.addEventListener("touchmove", blockTouchScroll, { passive: false });
          window.addEventListener("contextmenu", blockContextMenu, true);
          if (!start()) return finish(false);
          dragging = true;
          navigator.vibrate?.(10);
          update();
        }, LONG_PRESS_MS);
      }
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
      window.addEventListener("keydown", onKeyDown, true);
    }

    handle.addEventListener("pointerdown", onPointerDown);
    return () => {
      handle.removeEventListener("pointerdown", onPointerDown);
      cleanup?.();
    };
  }, [kind, itemRef, handleRef, wholeItem, grid]);
}
