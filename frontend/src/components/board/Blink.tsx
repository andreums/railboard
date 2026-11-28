import { useMemo, type CSSProperties, type ReactNode } from "react";
import { syncedDelay } from "../../lib/boardSync";

/** Parpadeo en fase con el resto de elementos <Blink> de la pantalla. */
export default function Blink({
  active,
  periodMs = 1000,
  children,
  style,
}: {
  active: boolean;
  periodMs?: number;
  children: ReactNode;
  style?: CSSProperties;
}) {
  // Recalcular solo al activar: el desfase se fija contra el reloj global.
  const delay = useMemo(() => syncedDelay(periodMs), [active, periodMs]);

  return (
    <div
      className={active ? "rb-blink" : undefined}
      style={{
        ...style,
        ...(active
          ? ({ "--rb-blink-period": `${periodMs}ms`, "--rb-blink-delay": delay } as CSSProperties)
          : null),
      }}
    >
      {children}
    </div>
  );
}
