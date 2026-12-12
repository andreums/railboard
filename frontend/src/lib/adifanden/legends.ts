/** Rótulos de los indicadores de andén: castellano, la lengua de la comunidad si la hay, e inglés. */
import { columnLegend, type Regional } from "../adifled/labels";

export interface AndenLegends {
  time: string[];
  train: string[];
  destination: string[];
  platform: string[];
}

export function legendsFor(regional: Regional): AndenLegends {
  const words = (column: Parameters<typeof columnLegend>[0]) => {
    const l = columnLegend(column, "departures", "REMARKS");
    return [l.es, ...(regional ? [l.regional[regional]] : []), l.en];
  };
  return { time: words("time"), train: words("train"), destination: words("place"), platform: words("platform") };
}
