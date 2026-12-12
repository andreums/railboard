/**
 * Tablero LED de MP Electronics para ADIF (estaciones de largo recorrido):
 * cabecera verde con el título en castellano e inglés, siete filas de cinco
 * paneles LED (hora, destino o procedencia, tren, vía y observaciones) y una
 * fila ancha de avisos que se desplaza.
 *
 * Portado de la réplica de destinoteca (código MIT, ver lib/adifled):
 * https://oierlauzi.github.io/destinoteca/catalogo/mp-electronics-adif-teleindicador/
 * Sin el logotipo de ADIF ni la placa del fabricante: destinoteca documenta
 * tableros sin logotipo (Madrid Puerta de Atocha, hacia 2009).
 */
import { useEffect, useMemo, useRef } from "react";
import type { BoardData } from "../hooks/useBoardData";
import BoardLoader from "../components/BoardLoader";
import { activeNotices } from "../lib/notices";
import { AMBER, DEFAULT_ADIF_OPTIONS, GREEN, RED, type AdifOptions } from "../lib/adifled/def";
import { adifFrame } from "../lib/adifled/railboard";
import { mount, type MountedAdif } from "../lib/adifled/render";
import type { Mode, Regional } from "../lib/adifled/labels";
import { FrameTicker } from "../lib/solari/ticker";

/** El naranja de los tableros de València Estació del Nord, filas y avisos del mismo color. */
export const ORANGE = "#ff6a1c";
const COLORS: Record<string, string> = { ambar: AMBER, amber: AMBER, verde: GREEN, green: GREEN, rojo: RED, red: RED, naranja: ORANGE, orange: ORANGE };
/** Color de las filas: ámbar (Madrid, por defecto), verde (Barcelona Sants), rojo o naranja (València). */
export const ledColorOf = (value: unknown): string => COLORS[String(value ?? "").trim().toLowerCase()] ?? AMBER;

const REGIONALS: readonly Regional[] = ["ca", "va", "eu", "gl"];
/** Lengua de los rótulos además del castellano y el inglés: «Salidas | Eixides | DEPARTURES». */
export const regionalOf = (value: unknown): Regional => {
  const v = String(value ?? "").trim().toLowerCase();
  return (REGIONALS as readonly string[]).includes(v) ? (v as Regional) : "";
};

export function AdifLedBoard({ data, color: colorParam, lang }: { data: BoardData; color?: string | null; lang?: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const board = useRef<MountedAdif | null>(null);
  const { rows, mode, loading, config, displayLanguages } = data;
  const boardMode: Mode = mode === "arrivals" ? "arrivals" : "departures";
  const color = ledColorOf(colorParam || config?.adifLedColor);
  const regional = regionalOf(lang ?? config?.adifRegional);
  // En naranja, la fila de avisos también es naranja (València); en los demás, roja.
  const wideColor = color === ORANGE ? ORANGE : DEFAULT_ADIF_OPTIONS.wideColor;
  const notices = activeNotices(config, displayLanguages).map((n) => n.text);
  const noticeKey = notices.join("\u0000");

  const options = useMemo<AdifOptions>(
    () => ({ ...DEFAULT_ADIF_OPTIONS, mode: boardMode, color, wideColor, regional }),
    [boardMode, color, wideColor, regional],
  );
  const frame = useMemo(
    () => adifFrame(rows, { mode: boardMode, regional, notices }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, boardMode, regional, noticeKey],
  );

  useEffect(() => {
    if (!host.current) return;
    const mounted = mount(host.current, options, { ticker: new FrameTicker() });
    board.current = mounted;
    return () => {
      mounted.destroy();
      board.current = null;
    };
    // Se monta una vez; los cambios de opciones van por setOptions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    board.current?.setOptions(options);
  }, [options]);

  useEffect(() => {
    board.current?.setFrame(frame);
  }, [frame]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", padding: "2vmin" }}>
      <div ref={host} style={{ width: "100%", height: "100%" }} />
      {loading && !config && <BoardLoader />}
    </div>
  );
}
