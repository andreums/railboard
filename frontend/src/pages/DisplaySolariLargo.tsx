/**
 * Salidas de largo recorrido del vestíbulo de Chamartín: dos paneles de
 * paletas de Solari bajo un mismo marco claro, con el rótulo «SALIDAS LARGO
 * RECORRIDO» y el nombre del fabricante en el borde inferior. El segundo
 * panel sigue con los trenes del primero.
 *
 * Los paneles son la réplica de destinoteca (código MIT, ver lib/solari).
 * Las medidas, colores y textos del marco están adaptados de la ficha de
 * destinoteca, «Salidas de largo recorrido del vestíbulo de Chamartín»
 * (https://oierlauzi.github.io/destinoteca/catalogo/salidas-largo-recorrido-chamartin/),
 * con licencia CC BY-SA 4.0. Son proporciones tomadas de fotografías, no
 * tamaños medidos.
 */
import { useEffect, useMemo, useRef } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { DEFAULT_OPTIONS } from "../lib/solari/def";
import { NO_PILLS } from "../lib/solari/drum";
import { boardBox } from "../lib/solari/geometry";
import { mount, type MountedSolari } from "../lib/solari/render";
import { departuresFrame, ROWS, rowCount, trainCardsOf } from "../lib/solari/railboard";
import { fileUrl } from "../lib/api";
import { FrameTicker } from "../lib/solari/ticker";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion";

/** La instalación, en sus propias unidades (las de la ficha de destinoteca). */
const SIZE = { width: 586, height: 138 };
const FRAME = { fill: "#e8e3cc", edge: "#b8b297" };
const TITLE = { text: "SALIDAS LARGO RECORRIDO", band: 14, size: 10, spacing: 4, color: "#3b3a35" };
const MAKER = { text: "solari&c. udine, italy", x: 174, y: 130, width: 116, height: 6, size: 1.8, color: "#57554c" };
const BOARDS = [{ x: 5, y: 14 }, { x: 295.4, y: 14 }];
const BOARD_WIDTH = 285;
/** Rotulación impresa: las mayúsculas miden ~0,72 del cuerpo. */
const CAP = 0.72;
const PANEL_FONT = "Helvetica, Arial, 'Liberation Sans', sans-serif";

const box = boardBox("largo");
const BOARD_HEIGHT = (BOARD_WIDTH * box.height) / box.width;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/** Llegadas: «procedencia» en lugar de «destino» y «llegada» en lugar de «salida». */
const ARRIVAL_LEGENDS = { d: "procedencia", h: "llegada" };
/**
 * Mixto en un panel pequeño (una o dos filas): cada fila dice en «por» si es LLEGADA o SALIDA.
 * En la instalación de dos paneles, el izquierdo es de salidas y el derecho de llegadas.
 */
const MIXED_LEGENDS = { d: "destino / procedencia", p: "lleg. / sal.", h: "hora" };

/** Rótulo y leyendas según el modo del display. */
function look(mode: string) {
  const arrivals = mode === "arrivals";
  const mixed = mode === "mixed";
  return {
    arrivals,
    mixed,
    title: mixed ? "LLEGADAS Y SALIDAS" : arrivals ? "LLEGADAS LARGO RECORRIDO" : "SALIDAS LARGO RECORRIDO",
    legends: mixed ? MIXED_LEGENDS : arrivals ? ARRIVAL_LEGENDS : undefined,
  };
}

/** Salidas, llegadas o ambas (modo mixto) de largo recorrido: ocho filas en la instalación de dos paneles; una o dos, en un único panel pequeño. */
export function SolariLargoBoard({ data, cards: cardsParam, rows: rowsParam }: { data: BoardData; cards?: string | null; rows?: string | null }) {
  const count = rowCount(rowsParam || data.config?.solariRows);
  return count < ROWS ? <SolariLargoSmall data={data} cards={cardsParam} count={count} /> : <SolariLargoInstallation data={data} cards={cardsParam} />;
}

function SolariLargoSmall({ data, cards: cardsParam, count }: { data: BoardData; cards?: string | null; count: number }) {
  const host = useRef<HTMLDivElement>(null);
  const board = useRef<MountedSolari | null>(null);
  const reduced = usePrefersReducedMotion();
  const { rows, mode, boardStationName, loading, config } = data;
  const { arrivals, mixed, title, legends } = look(mode);
  const cards = trainCardsOf(cardsParam || config?.solariTrainCards);
  const frame = useMemo(
    () => departuresFrame(rows, { station: boardStationName, cards, rows: count, arrivals, mixed, logoUrl: (p) => fileUrl(p) ?? p }),
    [rows, boardStationName, cards, count, arrivals, mixed],
  );
  useEffect(() => {
    if (!host.current) return;
    const mounted = mount(
      "largo",
      host.current,
      { ...DEFAULT_OPTIONS, framed: true, animate: !reduced, rows: count, title, ...(legends ? { legends } : {}) },
      { ticker: new FrameTicker() },
      NO_PILLS,
    );
    board.current = mounted;
    return () => {
      mounted.destroy();
      board.current = null;
    };
  }, [reduced, count, title]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    board.current?.setFrame(frame);
  }, [frame, reduced]);
  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin" }}>
      <div ref={host} style={{ width: "100%", height: "100%" }} />
      {loading && !config && <BoardLoader />}
    </div>
  );
}

function SolariLargoInstallation({ data, cards: cardsParam }: { data: BoardData; cards?: string | null }) {
  const hosts = useRef<(HTMLDivElement | null)[]>([]);
  const boards = useRef<MountedSolari[]>([]);
  const reduced = usePrefersReducedMotion();
  const { rows, mode, boardStationName, loading, config } = data;
  const { arrivals, mixed, title, legends } = look(mode);
  // Llegadas y salidas: el panel izquierdo, salidas; el derecho, llegadas (cada uno con sus
  // rótulos y su propia lista). Si no, el segundo panel sigue con los trenes del primero.
  const split = mixed;
  const legendsOf = (i: number) => (split ? (i === 0 ? undefined : ARRIVAL_LEGENDS) : legends);

  // Columna «tren»: rotulada, como en los años 80 (por defecto), o placas con el
  // logo de cada tipo de tren, como en los 2000. ?tren=imagen|texto la cambia
  // sin tocar la configuración.
  const cards = trainCardsOf(cardsParam || config?.solariTrainCards);

  const frames = useMemo(
    () =>
      BOARDS.map((_, i) =>
        split
          ? departuresFrame(rows, { station: boardStationName, cards, arrivals: i === 1, logoUrl: (p) => fileUrl(p) ?? p })
          : departuresFrame(rows, { station: boardStationName, skip: i * ROWS, cards, arrivals, logoUrl: (p) => fileUrl(p) ?? p }),
      ),
    [rows, boardStationName, cards, arrivals, split],
  );

  useEffect(() => {
    const ticker = new FrameTicker();
    boards.current = hosts.current.flatMap((host, i) => {
      const own = legendsOf(i);
      return host ? [mount("largo", host, { ...DEFAULT_OPTIONS, animate: !reduced, ...(own ? { legends: own } : {}) }, { ticker }, NO_PILLS)] : [];
    });
    return () => {
      boards.current.forEach((b) => b.destroy());
      boards.current = [];
    };
  }, [reduced, title]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    boards.current.forEach((b, i) => b.setFrame(frames[i]));
  }, [frames, reduced]);

  const margin = Math.min(MAKER.width, MAKER.height) * 0.08;

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          position: "relative",
          width: `min(98vw, calc(98vh * ${SIZE.width} / ${SIZE.height}))`,
          aspectRatio: `${SIZE.width} / ${SIZE.height}`,
        }}
      >
        <svg viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} aria-hidden="true">
          <rect x={0} y={0} width={SIZE.width} height={SIZE.height} fill={FRAME.fill} stroke={FRAME.edge} strokeWidth={0.6} />
          {(split
            ? [{ x: BOARDS[0].x + BOARD_WIDTH / 2, text: "SALIDAS" }, { x: BOARDS[1].x + BOARD_WIDTH / 2, text: "LLEGADAS" }]
            : [{ x: SIZE.width / 2, text: title }]
          ).map((t) => (
            <text
              key={t.text}
              x={t.x}
              y={(TITLE.band - TITLE.size) / 2 + TITLE.size}
              textAnchor="middle"
              fontFamily={PANEL_FONT}
              fontSize={TITLE.size / CAP}
              letterSpacing={TITLE.spacing}
              fill={TITLE.color}
            >
              {t.text}
            </text>
          ))}
          <text
            x={MAKER.x + MAKER.width - margin}
            y={MAKER.y + (MAKER.height - MAKER.size) / 2 + MAKER.size}
            textAnchor="end"
            fontFamily={PANEL_FONT}
            fontSize={MAKER.size / CAP}
            fill={MAKER.color}
          >
            {MAKER.text}
          </text>
        </svg>
        {BOARDS.map((at, i) => (
          <div
            key={i}
            ref={(el) => (hosts.current[i] = el)}
            style={{
              position: "absolute",
              left: pct(at.x, SIZE.width),
              top: pct(at.y, SIZE.height),
              width: pct(BOARD_WIDTH, SIZE.width),
              height: pct(BOARD_HEIGHT, SIZE.height),
            }}
          />
        ))}
      </div>
      {loading && !config && <BoardLoader />}
    </div>
  );
}
