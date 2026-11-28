import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

type Phase = "hold" | "move" | "rest" | "fade" | "reset";

/**
 * Texto que solo se desplaza si no cabe. Ciclo:
 *   hold (espera al inicio) → move (desplazamiento a velocidad constante)
 *   → rest (espera al final) → fade (fundido) → reset (vuelve al inicio, oculto)
 *   → hold (reaparece con fundido)
 * La duración del desplazamiento depende de la distancia, no es fija.
 */
export default function Marquee({
  text,
  color,
  bold,
  fontSize,
  speedPxPerSec = 60,
  holdMs = 3000,
  restMs = 2000,
}: {
  text: string;
  color: string;
  bold?: boolean;
  fontSize?: string;
  speedPxPerSec?: number;
  holdMs?: number;
  restMs?: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [distance, setDistance] = useState(0);
  const [phase, setPhase] = useState<Phase>("hold");

  // Medir desbordamiento (y re-medir al redimensionar o cambiar el texto).
  useLayoutEffect(() => {
    const measure = () => {
      const wrap = wrapRef.current;
      const el = textRef.current;
      if (!wrap || !el) return;
      const overflow = el.scrollWidth - wrap.clientWidth;
      setDistance(overflow > 1 ? overflow : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [text, fontSize]);

  // Reiniciar el ciclo si cambia el texto o la distancia.
  useEffect(() => {
    setPhase("hold");
  }, [text, distance]);

  const moveMs = distance > 0 ? Math.round((distance / speedPxPerSec) * 1000) : 0;

  // Máquina de estados temporizada.
  useEffect(() => {
    if (distance === 0) return;
    const next: Record<Phase, [Phase, number]> = {
      hold: ["move", holdMs],
      move: ["rest", moveMs],
      rest: ["fade", restMs],
      fade: ["reset", 600],
      reset: ["hold", 50],
    };
    const [to, ms] = next[phase];
    const id = window.setTimeout(() => setPhase(to), ms);
    return () => window.clearTimeout(id);
  }, [phase, distance, moveMs, holdMs, restMs]);

  return (
    <div ref={wrapRef} className="rb-marquee">
      <span
        ref={textRef}
        className="rb-marquee__text"
        data-phase={distance > 0 ? phase : undefined}
        style={
          {
            color,
            fontWeight: bold ? 700 : 400,
            fontSize: fontSize ?? "inherit",
            "--rb-marquee-distance": `${distance}px`,
            "--rb-marquee-move": `${moveMs}ms`,
          } as CSSProperties
        }
      >
        {text}
      </span>
    </div>
  );
}
