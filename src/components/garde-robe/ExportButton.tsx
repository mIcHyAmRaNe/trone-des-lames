import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "../../i18n";

const MENU_WIDTH = 220;

/**
 * Bouton d'export scindé : le clic principal exporte le PNG tel quel, la
 * flèche ouvre un menu avec l'export en Zoom X2 (assets @2X du CDN). Le menu
 * passe par un portail, comme ExportMenu, pour échapper aux overflow des
 * cartes environnantes.
 */
export default function ExportButton({
  onExport,
  onExport2x,
  lang = "fr",
}: {
  onExport: () => void;
  onExport2x: () => void;
  lang?: Lang;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const arrowRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const label = lang === "en" ? "Export" : "Exporter";
  const menuLabel = lang === "en" ? "Export options" : "Options d'export";
  const zoomLabel = lang === "en" ? "Export at 2× zoom" : "Exporter en Zoom X2";

  function toggle() {
    if (open) return setOpen(false);
    const rect = arrowRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({
      top: rect.bottom + 6,
      left: Math.max(
        8,
        Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8),
      ),
    });
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !arrowRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        arrowRef.current?.focus();
      }
    };
    const close = () => setOpen(false);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <div className="flex min-w-0 flex-1">
        <button
          type="button"
          onClick={onExport}
          className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 border border-r-0 border-gold/45 px-2.5 py-2 text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-gold-light transition-colors hover:border-gold hover:bg-gold/10"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 flex-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
          </svg>
          {label}
        </button>
        <button
          ref={arrowRef}
          type="button"
          onClick={toggle}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={menuLabel}
          title={menuLabel}
          className={`grid w-8 flex-none cursor-pointer place-items-center border border-gold/45 text-gold-light transition-colors hover:border-gold hover:bg-gold/10 ${
            open ? "border-gold bg-gold/10" : ""
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </div>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={menuLabel}
            style={{ top: pos.top, left: pos.left, width: MENU_WIDTH }}
            className="fixed z-50 border border-gold/25 bg-ink-2 py-1 shadow-deep"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onExport2x();
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-parchment-dim transition-colors hover:bg-gold/10 hover:text-parchment"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6" />
              </svg>
              <span className="flex-1">{zoomLabel}</span>
              <span className="text-[0.625rem] tabular-nums text-gold/70">×2</span>
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
