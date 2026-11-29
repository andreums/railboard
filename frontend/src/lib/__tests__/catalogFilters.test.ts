import { describe, it, expect } from "vitest";
import { logoOrigin, networkOfType, filterTrainTypes, filterOperators, typeNetworks, EMPTY_TYPE_FILTER } from "../catalogFilters";
import type { Route, TrainType, Operator } from "../api";

const route = (code: string, network: string, typeCode?: string) =>
  ({ code, network, typeCode, name: code, operator: "Renfe", color: "#000", headwayMin: 10, platforms: [], numbers: [], stations: [] }) as Route;
const routes = [route("MA-C1", "Cercanías Madrid"), route("R1", "Rodalies de Catalunya"), route("REG-VLC", "Rodalies de Catalunya - Regionals", "R16")];
const type = (id: number, code: string, name: string, logo: string | null, icon: string | null = null) =>
  ({ id, code, name, color: "#000", logo_url: logo, destination_icon_url: icon }) as TrainType;
const types = [
  type(1, "MA-C1", "Cercanías Madrid C-1", "/uploads/product-ma-c1.svg", "/uploads/line-ma-c1.svg"),
  type(2, "R1", "R1 Rodalies Barcelona", "/uploads/import-types-r1-ab12.png", "/uploads/line-r1.svg"),
  type(3, "R16", "Regional Exprés", "/uploads/1712345-logo.png", null),
  type(4, "AVE", "Alta Velocidad", null, null),
];

describe("logoOrigin", () => {
  it.each([
    [null, "none"],
    ["", "none"],
    ["/uploads/product-ave.svg", "generated"],
    ["/uploads/tgn-line-rt1.svg", "generated"],
    ["/uploads/operator-renfe.svg", "generated"],
    ["/uploads/import-operators-renfe-1a2b.png", "imported"],
    ["/uploads/1712345678-renfe.png", "uploaded"],
    ["https://example.com/x.png", "external"],
  ])("%s → %s", (url, origin) => expect(logoOrigin(url)).toBe(origin));
});

describe("networkOfType", () => {
  it("matches by route code or typeCode", () => {
    expect(networkOfType({ code: "MA-C1" }, routes)).toBe("Cercanías Madrid");
    expect(networkOfType({ code: "R16" }, routes)).toBe("Rodalies de Catalunya - Regionals");
    expect(networkOfType({ code: "AVE" }, routes)).toBe("");
  });
});

describe("filterTrainTypes", () => {
  const codes = (f: Partial<typeof EMPTY_TYPE_FILTER>) => filterTrainTypes(types, routes, { ...EMPTY_TYPE_FILTER, ...f }).map((t) => t.code);
  it("searches code and name ignoring accents and case", () => {
    expect(codes({ query: "cercanias" })).toEqual(["MA-C1"]);
    expect(codes({ query: "r1" })).toEqual(["R1", "R16"]);
  });
  it("filters by network, including types without one", () => {
    expect(codes({ network: "Rodalies de Catalunya" })).toEqual(["R1"]);
    expect(codes({ network: "__none__" })).toEqual(["AVE"]);
  });
  it("filters by logo and icon origin", () => {
    expect(codes({ logo: "none" })).toEqual(["AVE"]);
    expect(codes({ logo: "imported" })).toEqual(["R1"]);
    expect(codes({ icon: "none" })).toEqual(["R16", "AVE"]);
  });
  it("lists networks sorted", () => {
    expect(typeNetworks(types, routes)).toEqual(["Cercanías Madrid", "Rodalies de Catalunya", "Rodalies de Catalunya - Regionals"]);
  });
});

describe("filterOperators", () => {
  const ops = [
    { id: 1, name: "Renfe", logo_url: "/uploads/operator-renfe.svg" },
    { id: 2, name: "Iryo", logo_url: "/uploads/1700-iryo.png" },
    { id: 3, name: "Ouigo", logo_url: null },
  ] as Operator[];
  it("filters by name and logo origin", () => {
    expect(filterOperators(ops, { query: "ir", logo: "" }).map((o) => o.name)).toEqual(["Iryo"]);
    expect(filterOperators(ops, { query: "", logo: "generated" }).map((o) => o.name)).toEqual(["Renfe"]);
    expect(filterOperators(ops, { query: "", logo: "none" }).map((o) => o.name)).toEqual(["Ouigo"]);
  });
});
