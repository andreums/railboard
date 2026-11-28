import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Phase = "idle" | "out" | "in";

/**
 * Gira verticalmente cuando cambia `flapKey`: el contenido antiguo sale
 * (0 → 90°) y el nuevo entra (-90° → 0). El primer render no anima.
 */
export default function Flap({
  flapKey,
  children,
  halfMs = 280,
  style,
}: {
  flapKey: string | number;
  children: ReactNode;
  halfMs?: number;
  style?: CSSProperties;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const prevKey = useRef(flapKey);
  const prevChildren = useRef<ReactNode>(children);
  const outgoing = useRef<ReactNode>(null);

  const changing = prevKey.current !== flapKey;
  if (changing && phase !== "out") {
    // Congelar lo que se estaba mostrando para animar su salida.
    outgoing.current = prevChildren.current;
  }

  useEffect(() => {
    if (prevKey.current !== flapKey) {
      prevKey.current = flapKey;
      setPhase("out");
    }
  }, [flapKey]);

  useEffect(() => {
    if (phase === "idle") prevChildren.current = children;
  });

  const onAnimationEnd = () => {
    if (phase === "out") setPhase("in");
    else if (phase === "in") setPhase("idle");
  };

  const className =
    "rb-flap" + (phase === "out" ? " rb-flap--out" : phase === "in" ? " rb-flap--in" : "");

  return (
    <span
      className={className}
      onAnimationEnd={onAnimationEnd}
      style={{ ...style, ["--rb-flap-half" as string]: `${halfMs}ms` }}
    >
      {phase === "out" || changing ? outgoing.current : children}
    </span>
  );
}
