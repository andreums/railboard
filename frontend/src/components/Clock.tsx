import { useEffect, useRef, useState } from "react";
import { displayClockIsFake, displayNow, displayTimeFor } from "../lib/simClock";

/**
 * Reloj del panel. Con reloj ficticio marca la hora simulada del display
 * (lib/simClock.ts), la misma que siguen la megafonía y la retirada de trenes,
 * y no vuelve a empezar al recargar. Sin display registrado (vistas previas),
 * cuenta desde que se monta.
 */
export default function Clock({
  mode = "real",
  fakeTime = "12:00:00",
  fakeStepSeconds = 1,
  inline = false,
}: {
  mode?: "real" | "fake";
  fakeTime?: string;
  fakeStepSeconds?: number;
  /** Hereda tipografía y tamaño del contenedor; segundos al 60%. */
  inline?: boolean;
}) {
  const mountedAt = useRef(Date.now());
  useEffect(() => {
    mountedAt.current = Date.now();
  }, [mode, fakeTime, fakeStepSeconds]);

  const read = (): Date => {
    if (mode !== "fake") return new Date();
    if (displayClockIsFake()) return displayNow();
    return displayTimeFor({ clockMode: "fake", clockFakeTime: fakeTime, clockFakeStepSeconds: fakeStepSeconds }, Date.now(), mountedAt.current);
  };
  const [now, setNow] = useState(read);

  useEffect(() => {
    setNow(read());
    const t = setInterval(() => setNow(read()), 250);
    return () => clearInterval(t);
  }, [mode, fakeTime, fakeStepSeconds]); // eslint-disable-line react-hooks/exhaustive-deps

  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  if (inline) {
    return (
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        {hh}:{mm}<small style={{ fontSize: "60%" }}>:{ss}</small>
      </span>
    );
  }
  return (
    <div className="text-right text-current">
      <div className="font-mono text-5xl tracking-wider">
        {hh}:{mm}<span className="text-current">:{ss}</span>
      </div>
    </div>
  );
}
