import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Reduce el tamaño de letra (sin bajar de `minScale`) hasta que el contenido
 * cabe en una sola línea dentro de su contenedor.
 */
export default function FitText({
  children,
  minScale = 0.5,
  style,
}: {
  children: ReactNode;
  minScale?: number;
  style?: CSSProperties;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const fit = () => {
      const wrap = wrapRef.current;
      const inner = innerRef.current;
      if (!wrap || !inner) return;
      // Medir a escala 1 para no acumular errores.
      inner.style.fontSize = "100%";
      const ratio = wrap.clientWidth / Math.max(1, inner.scrollWidth);
      const next = Math.max(minScale, Math.min(1, ratio));
      inner.style.fontSize = `${next * 100}%`;
      setScale(next);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [children, minScale]);

  return (
    <div ref={wrapRef} style={{ width: "100%", overflow: "hidden", whiteSpace: "nowrap", ...style }}>
      <span ref={innerRef} style={{ display: "inline-block", fontSize: `${scale * 100}%` }}>{children}</span>
    </div>
  );
}
