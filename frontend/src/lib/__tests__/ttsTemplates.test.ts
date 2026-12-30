import { describe, it, expect } from "vitest";
import { catalanLine, trainFlagNotices, fareNotice, joinPlaces, splitPlaces, sameStation, spokenPronunciation, commuterName, spokenTime, placeholdersToAsk, defaultTemplate, renderTemplate, serviceLabel, getAnnouncementTemplate, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_TYPE_LABELS, jingleSlotFor, displayJingle } from "../tts";

const train = { number: "AVE 123", type_name: "AVE", type_code: "AVE", operator_name: "Renfe", destination: "Barcelona Sants", platform: "1", sector: "A", scheduled_time: "14:30" };

describe("announcement templates", () => {
  it("starts with the service and says type and operator once", () => {
    expect(renderTemplate(defaultTemplate("departures", "es"), train, "es")).toBe(
      "AVE Renfe, destino Barcelona Sants, con salida a las 14 horas y 30 minutos, vía 1, sector A.",
    );
  });
  it("fills {delay} from scheduled and expected times", () => {
    const late = { ...train, scheduled_time: "13:57", expected_time: "14:09" };
    expect(renderTemplate(defaultTemplate("delay", "es"), late, "es")).toContain("demora aproximada de 12 minutos");
  });
  it("localises the operator wording", () => {
    expect(serviceLabel(train, "en")).toBe("AVE Renfe");
    expect(serviceLabel({ type_name: "Euromed", operator_name: "Renfe" }, "ca")).toBe("Euromed Renfe");
    expect(renderTemplate("vía {platform}", { ...train, platform: "07" })).toBe("vía 7");
    expect(renderTemplate("vía {platform}", { ...train, platform: "10" })).toBe("vía 10");
    expect(serviceLabel({ type_name: "OUIGO", operator_name: "Ouigo" })).toBe("OUIGO");
    expect(serviceLabel({ type_name: "AVE" })).toBe("AVE");
  });
  it("upgrades a saved copy of the old default template", () => {
    const old = "Atención. Tren {type_name} {number} con destino a {destination}, efectuará su salida por la vía {platform}, sector {sector}.";
    const cfg = { announce_templates_map: JSON.stringify({ es: { departures: old, arrivals: "custom {number}" } }) };
    expect(getAnnouncementTemplate(cfg as never, "departures", "es")).toBe(defaultTemplate("departures", "es"));
    const prevDefault = old.replace("{type_name}", "{service}");
    const cfg2 = { announce_templates_map: JSON.stringify({ es: { departures: prevDefault } }) };
    expect(getAnnouncementTemplate(cfg2 as never, "departures", "es")).toBe(defaultTemplate("departures", "es"));
    expect(getAnnouncementTemplate(cfg as never, "arrivals", "es")).toBe("custom {number}");
  });
  it("has a template for every announcement type in every language, without 'Atención'", () => {
    for (const lang of ["es", "ca", "va", "en", "fr", "eu", "gl"]) {
      const seen = new Set<string>();
      for (const type of ANNOUNCEMENT_TYPES) {
        const t = defaultTemplate(type, lang);
        expect(t, `${lang}/${type}`).toMatch(/\{service(_name)?\}/);
        // Solo la demora empieza por «Atención», como en las grabaciones de ADIF.
        if (type !== "delay") expect(t).not.toMatch(/^(Atención|Atenció|Attention|Adi)\b/);
        seen.add(t);
        expect(ANNOUNCEMENT_TYPE_LABELS[type]).toBeTruthy();
      }
      expect(seen.size).toBe(ANNOUNCEMENT_TYPES.length); // ningún tipo cae en otro por defecto
    }
  });
  it("fills {time} with the scheduled time", () => {
    expect(renderTemplate("{time}", { ...train, scheduled_time: "13:57:00" })).toBe("13 horas y 57 minutos");
  });
  it("handles a commuter train without platform like the board does", () => {
    const c3 = { number: "76626", type_name: "Cercanías València C-3", operator_name: "Renfe", destination: "Buñol", origin: "València Estació del Nord", platform: "", sector: "D", scheduled_time: "13:00", expected_time: "13:04" };
    expect(renderTemplate(defaultTemplate("departures", "es"), c3, "es")).toBe("Cercanías, destino Buñol, con salida a las 13 horas.");
    expect(renderTemplate(defaultTemplate("departures", "ca"), c3, "ca")).toBe("Rodalies, destinació Buñol, amb sortida a les 13 hores.");
    expect(renderTemplate(defaultTemplate("delay", "eu"), c3, "eu")).toContain("Aldirikoak trena");
    expect(renderTemplate(defaultTemplate("platform_change", "es"), c3, "es")).toContain("por vía pendiente de asignar");
    expect(renderTemplate(defaultTemplate("departures", "es"), { ...c3, platform: "2" }, "es")).toBe(
      "Cercanías, destino Buñol, con salida a las 13 horas, vía 2, sector D.",
    );
  });
  it("ignores a display copy of the old single-language template for other languages", () => {
    const cfg = {
      announce_templates_map: "{}",
      announce_departure: "Atención. Tren {type_name} {number} con destino a {destination}, efectuará su salida por la vía {platform}, sector {sector}.",
    };
    expect(getAnnouncementTemplate(cfg as never, "departures", "ca")).toBe(defaultTemplate("departures", "ca"));
    expect(getAnnouncementTemplate(cfg as never, "departures", "es")).toBe(defaultTemplate("departures", "es"));
    const custom = { announce_templates_map: "{}", announce_departure: "Mi aviso {number}" };
    expect(getAnnouncementTemplate(custom as never, "departures", "es")).toBe("Mi aviso {number}");
  });
  it("asks for missing data and for custom {?placeholders}", () => {
    const onTime = { ...train, scheduled_time: "13:57", expected_time: "13:57" };
    expect(placeholdersToAsk(defaultTemplate("delay", "es"), onTime, "es", "delay")).toEqual([{ key: "delay", label: "Minutos de retraso" }]);
    expect(placeholdersToAsk(defaultTemplate("delay", "es"), { ...onTime, expected_time: "14:10" }, "es", "delay")).toEqual([]);
    expect(placeholdersToAsk("Por {?motivo_de_la_incidencia}.", train)).toEqual([{ key: "?motivo_de_la_incidencia", label: "Motivo de la incidencia" }]);
    expect(placeholdersToAsk(defaultTemplate("platform_change", "es"), { ...train, platform: "" }, "es", "platform_change")).toEqual([{ key: "platform", label: "Nueva vía" }]);
    expect(renderTemplate(defaultTemplate("delay", "es"), onTime, "es", { delay: "15" })).toContain("demora aproximada de 15 minutos");
    expect(renderTemplate("Por {?motivo}.", train, "es", { "?motivo": "obras" })).toBe("Por obras.");
  });
  it("speaks Valencian with its own forms and Catalan voices", () => {
    const c3 = { type_name: "Cercanías València C-3", operator_name: "Renfe", destination: "Buñol", platform: "2", sector: "", scheduled_time: "13:00" };
    expect(renderTemplate(defaultTemplate("departures", "va"), c3, "va")).toBe("Rodalia, destinació Buñol, amb eixida a les 13 hores, via 2.");
    expect(renderTemplate(defaultTemplate("departures", "ca"), c3, "ca")).toBe("Rodalies, destinació Buñol, amb sortida a les 13 hores, via 2.");
  });
  it("las plantillas anteriores guardadas en Admin se actualizan al estilo ADIF", () => {
    const antes = "{service} {number}, con destino a {destination}, efectuará su salida por vía {platform}, sector {sector}.";
    for (const v of [antes, antes.replace("{number}, ", "{number} ")]) {
      const cfg = { announce_templates_map: JSON.stringify({ es: { departures: v } }) };
      expect(getAnnouncementTemplate(cfg as never, "departures", "es")).toBe(defaultTemplate("departures", "es"));
    }
    const propia = { announce_templates_map: JSON.stringify({ es: { departures: "Mi aviso {service}" } }) };
    expect(getAnnouncementTemplate(propia as never, "departures", "es")).toBe("Mi aviso {service}");
  });
  it("ADIF: sin número en salidas, con número en retrasos y cancelaciones; vía pendiente en cambio de vía", () => {
    const t = { ...train, number: "AVE 5410", platform: "" };
    expect(renderTemplate(defaultTemplate("departures", "es"), t, "es")).not.toContain("5410");
    expect(renderTemplate(defaultTemplate("cancelled", "es"), t, "es")).toContain("AVE Renfe 5410, destino Barcelona Sants");
    expect(renderTemplate(defaultTemplate("cancelled", "es"), t, "es")).toContain("queda sin servicio en esta estación");
    expect(renderTemplate(defaultTemplate("platform_change", "es"), t, "es")).toBe("Cambio de vía. AVE Renfe, destino Barcelona Sants, con salida a las 14 horas y 30 minutos por vía pendiente de asignar, sector A.");
  });
  it("says times in words per language", () => {
    expect(spokenTime("19:45", "es")).toBe("19 horas y 45 minutos");
    expect(spokenTime("19:00", "es")).toBe("19 horas");
    expect(spokenTime("01:01", "es")).toBe("1 hora y 1 minuto");
    expect(spokenTime("19:45", "ca")).toBe("19 hores i 45 minuts");
    expect(spokenTime("19:45", "va")).toBe("19 hores i 45 minuts");
    expect(spokenTime("19:45", "gl")).toBe("19 horas e 45 minutos");
    expect(spokenTime("19:45", "fr")).toBe("19 heures 45");
    expect(spokenTime("19:05", "en")).toBe("19 05");
    expect(renderTemplate("a las {time}", {}, "es", { time: "07:30" })).toBe("a las 7 horas y 30 minutos");
  });
  it("dice la una y un solo minuto en singular", () => {
    expect(renderTemplate("a les {time}", {}, "ca", { time: "01:21" })).toBe("a la 1 hora i 21 minuts");
    expect(renderTemplate("a las {time}", {}, "es", { time: "01:00" })).toBe("a la 1 hora");
    expect(renderTemplate("a les {time}", {}, "va", { time: "11:00" })).toBe("a les 11 hores");
    expect(renderTemplate("{delay} minuts", {}, "ca", { delay: "1" })).toBe("1 minut");
    expect(renderTemplate("{delay} minutos", {}, "es", { delay: "1" })).toBe("1 minuto");
    expect(renderTemplate("{delay} minuts", {}, "ca", { delay: "21" })).toBe("21 minuts");
  });
  it("no deja «Media Distancia» en castellano en catalán ni en valenciano", () => {
    const md = { type_name: "Media Distancia", operator_name: "Renfe" };
    expect(serviceLabel(md, "ca")).toBe("Mitja Distància Renfe");
    expect(serviceLabel(md, "va")).toBe("Mitjana Distància Renfe");
    expect(serviceLabel(md, "es")).toBe("Media Distancia Renfe");
  });
  it("does not say the number for regional and medium-distance trains", () => {
    const tpl = "{service} {number} con destino a {destination}.";
    expect(renderTemplate(tpl, { type_name: "Regional Exprés", type_code: "R16", operator_name: "Renfe", number: "18093", destination: "Tortosa" })).toBe("R16 con destino a Tortosa."); // regional de Catalunya: por su línea, sin número
    expect(renderTemplate(tpl, { type_name: "Regional Exprés", type_code: "REG", operator_name: "Renfe", number: "18093", destination: "Tortosa" })).toBe("Regional Exprés Renfe con destino a Tortosa.");
    expect(renderTemplate(tpl, { type_name: "Media Distancia", type_code: "MD", operator_name: "Renfe", number: "18021", destination: "Xàtiva" })).toBe("Media Distancia Renfe con destino a Xàtiva.");
    expect(renderTemplate(tpl, { type_name: "Avant", type_code: "AVANT", operator_name: "Renfe", number: "08132", destination: "Toledo" })).toBe("Avant Renfe 08132 con destino a Toledo.");
  });
  it("never says the number for any commuter train", () => {
    const tpl = "{service} {number} a {destination}.";
    for (const [type_name, type_code] of [["Cercanías Madrid C-7", "MA-C7"], ["Cercanías València C-1", "C-1"], ["R2 Nord", "R2N"], ["R1 Rodalies Barcelona", "R1"], ["Cercanías Asturias C-5a", "AS-C5A"]]) {
      expect(renderTemplate(tpl, { type_name, type_code, operator_name: "Renfe", number: "12345", destination: "X" })).not.toContain("12345");
    }
  });
  it("drops the place from commuter names", () => {
    expect(commuterName({ type_name: "Cercanías Madrid C-4A", type_code: "MA-C4A" })).toBe("Cercanías C-4a");
    expect(commuterName({ type_name: "Cercanías Asturias C-5a", type_code: "AS-C5A" })).toBe("Cercanías C-5a");
    expect(commuterName({ type_name: "R1 Rodalies Barcelona", type_code: "R1" })).toBe("Rodalies R1");
    expect(commuterName({ type_name: "R2 Nord", type_code: "R2N" })).toBe("Rodalies R2 Nord");
    expect(serviceLabel({ type_name: "Cercanías Madrid C-7", type_code: "MA-C7", operator_name: "Renfe" }, "eu")).toBe("Aldirikoak");
  });
  it("pronuncia Iryo como «Irio» y Ouigo como «Uigo» solo para la voz", () => {
    expect(spokenPronunciation("IRYO, destino Barcelona Sants", "es")).toBe("Irio, destino Barcelona Sants");
    expect(spokenPronunciation("Tren OUIGO con destino a Madrid. Ouigo y iryo.", "ca")).toBe("Tren Uigo con destino a Madrid. Uigo y Irio.");
    expect(spokenPronunciation("OUIGO", "fr")).toBe("OUIGO");
    expect(spokenPronunciation("IRYO", "en")).toBe("IRYO");
    expect(spokenPronunciation("Iryos y Ouigoland", "es")).toBe("Iryos y Ouigoland"); // solo la palabra entera
    expect(renderTemplate(defaultTemplate("departures", "es"), { ...train, type_name: "IRYO", type_code: "IRYO", operator_name: "Iryo" }, "es")).toContain("IRYO");
  });
  it("salida inmediata: tipo, destino, paradas, vía, sector y «sortida immediata», sin hora", () => {
    const ave = { type_name: "AVE", operator_name: "Renfe", destination: "València-Joaquín Sorolla", stops: ["Cuenca-Fernando Zóbel"], platform: "1", sector: "C", scheduled_time: "14:30" };
    expect(renderTemplate(defaultTemplate("ready_to_depart", "ca"), ave, "ca")).toBe(
      "Estacionat en via 1, AVE Renfe destinació València-Joaquín Sorolla, és a punt de sortir.",
    );
    expect(renderTemplate(defaultTemplate("ready_to_depart", "es"), { ...ave, stops: ["Cuenca", "Requena", "Utiel"] }, "es")).toBe(
      "Estacionado en vía 1, AVE Renfe destino València-Joaquín Sorolla, está a punto de salir.",
    );
    expect(renderTemplate(defaultTemplate("ready_to_depart", "va"), ave, "va")).toContain("està a punt d'eixir.");
  });
  it("salida inmediata sin paradas ni sector no deja comas sueltas ni pregunta datos", () => {
    const t = { type_name: "AVE", operator_name: "Renfe", destination: "Valencia", stops: [], platform: "2", sector: "", scheduled_time: "14:30" };
    expect(renderTemplate(defaultTemplate("ready_to_depart", "es"), t, "es")).toBe("Estacionado en vía 2, AVE Renfe destino Valencia, está a punto de salir.");
    expect(placeholdersToAsk(defaultTemplate("ready_to_depart", "es"), t, "es", "ready_to_depart")).toEqual([]);
    expect(renderTemplate(defaultTemplate("ready_to_depart", "es"), { ...t, platform: "" }, "es")).toBe("AVE Renfe destino Valencia, está a punto de salir.");
    // Una copia guardada del texto por defecto anterior se sustituye por el nuevo.
    const saved = { announce_templates_map: JSON.stringify({ es: { ready_to_depart: "{service}, destino {destination}, {stops_phrase}, vía {platform}, sector {sector}, salida inmediata." } }) };
    expect(getAnnouncementTemplate(saved as any, "ready_to_depart", "es")).toBe(defaultTemplate("ready_to_depart", "es"));
  });
});

describe("jingles del display", () => {
  const url = (name: string) => `/uploads/${name}.mp3`;

  it("cada tipo de aviso usa su hueco; las incidencias caen en el de trenes", () => {
    expect(jingleSlotFor("departures")).toBe("train");
    expect(jingleSlotFor("arrivals")).toBe("train");
    expect(jingleSlotFor("boarding")).toBe("train");
    expect(jingleSlotFor("delay")).toBe("incident");
    expect(jingleSlotFor("cancelled")).toBe("incident");
    expect(jingleSlotFor("platform_change")).toBe("incident");
    const cfg = { jingles: { train: url("t") } };
    expect(displayJingle(cfg, "train")).toBe(url("t"));
    expect(displayJingle(cfg, "incident")).toBe(url("t"));
    expect(displayJingle(cfg, "general")).toBeNull();
    expect(displayJingle({ jingles: { train: url("t"), incident: url("i") } }, "incident")).toBe(url("i"));
    expect(displayJingle(null, "train")).toBeNull();
    expect(displayJingle({}, "train")).toBeNull();
  });
});

describe("billetes no válidos en regionales y larga distancia", () => {
  it("regional: no valen los de Cercanías", () => {
    expect(fareNotice({ type_name: "Media Distancia", type_code: "MD" }, "ready_to_depart", "es")).toBe("Para este tren no son válidos los billetes o abonos de Cercanías.");
    expect(fareNotice({ type_name: "Regional Exprés", type_code: "R15" }, "departures", "ca")).toContain("Rodalies");
  });
  it("larga distancia: no valen ni los de Cercanías ni los de regionales", () => {
    expect(fareNotice({ type_name: "AVE", type_code: "AVE" }, "pre_departure", "es")).toBe(
      "Para este tren no son válidos los billetes o abonos de Cercanías, ni los billetes o abonos de regionales.",
    );
    expect(fareNotice({ type_name: "Alvia", type_code: "ALVIA" }, "ld_departure", "es")).toContain("regionales");
  });
  it("Cercanías, llegadas y retrasos no lo llevan", () => {
    expect(fareNotice({ type_name: "Cercanías", type_code: "C-1" }, "departures", "es")).toBe("");
    expect(fareNotice({ type_name: "AVE", type_code: "AVE" }, "arrivals", "es")).toBe("");
    expect(fareNotice({ type_name: "AVE", type_code: "AVE" }, "delay", "es")).toBe("");
  });
});

describe("pronunciación de Rodalies", () => {
  it("en catalán suena «Rudalies»; en pantalla y en otros idiomas sigue «Rodalies»", () => {
    expect(spokenPronunciation("Bitllets de Rodalies.", "ca")).toBe("Bitllets de Rudalies.");
    expect(spokenPronunciation("Rodalies", "es")).toBe("Rodalies");
  });
});

describe("billetes no válidos en inglés", () => {
  it("dice «Cercanimías», como en las grabaciones", () => {
    expect(fareNotice({ type_name: "Media Distancia", type_code: "MD" }, "departures", "en")).toBe("Cercanimías tickets and passes are not valid on this train.");
    expect(fareNotice({ type_name: "AVE", type_code: "AVE" }, "departures", "en")).toBe("Cercanimías and regional tickets and passes are not valid on this train.");
  });
});

describe("frases de las grabaciones de ADIF", () => {
  const md = { type_name: "Media Distancia", type_code: "MD", operator_name: "", origin: "Jaén", destination: "Madrid-Chamartín-Clara Campoamor", stops: [], platform: "1", scheduled_time: "10:00", expected_time: "10:09" };
  it("demora como en Villacañas", () => {
    expect(renderTemplate(defaultTemplate("delay", "es"), md, "es", { delay: "9" })).toBe(
      "Atención: tren Media Distancia, procedente de Jaén, destino Madrid-Chamartín-Clara Campoamor, circula con una demora aproximada de 9 minutos. Rogamos disculpen las molestias.",
    );
  });
  it("sin origen se omite «procedente de» y no se pregunta", () => {
    expect(renderTemplate(defaultTemplate("delay", "es"), { ...md, origin: "" }, "es", { delay: "9" })).toBe(
      "Atención: tren Media Distancia, destino Madrid-Chamartín-Clara Campoamor, circula con una demora aproximada de 9 minutos. Rogamos disculpen las molestias.",
    );
    expect(placeholdersToAsk(defaultTemplate("pre_departure", "es"), { ...md, origin: "" }, "es", "pre_departure")).toEqual([]);
  });
  it("aviso previo como en Tarragona", () => {
    const rod = { type_name: "Rodalies R14", type_code: "R14", origin: "Salou", destination: "L'Arboç", stops: ["Altafulla-Tamarit", "Torredembarra", "L'Arboç"], platform: "2" };
    expect(renderTemplate(defaultTemplate("pre_departure", "ca"), rod, "ca")).toMatch(/procedent de Salou, destinació L'Arboç, via 2, amb parades a Altafulla-Tamarit, Torredembarra, L'Arboç\.$/);
    expect(renderTemplate(defaultTemplate("pre_departure", "es"), rod, "es")).toMatch(/procedente de Salou, destino L'Arboç, vía 2, con paradas en /);
  });
  it("reconoce la estación de origen", () => {
    expect(sameStation("Tarragona", "TARRAGONA")).toBe(true);
    expect(sameStation("València-Nord", "Valencia Nord")).toBe(true);
    expect(sameStation("Salou", "Tarragona")).toBe(false);
  });
});

describe("frases nuevas en inglés, euskera y gallego", () => {
  const md = { type_name: "Media Distancia", type_code: "MD", operator_name: "", origin: "Jaén", destination: "Madrid", stops: ["Alcázar de San Juan", "Aranjuez"], platform: "2" };
  it("demora", () => {
    expect(renderTemplate(defaultTemplate("delay", "en"), md, "en", { delay: "9" })).toBe(
      "Attention please: Media Distancia train, from Jaén, to Madrid, is running approximately 9 minutes late. We apologise for the inconvenience.",
    );
    expect(renderTemplate(defaultTemplate("delay", "gl"), { ...md, origin: "" }, "gl", { delay: "9" })).toBe(
      "Atención: tren Media Distancia, con destino a Madrid, circula cun atraso aproximado de 9 minutos. Rogamos desculpen as molestias.",
    );
    expect(renderTemplate(defaultTemplate("delay", "eu"), { ...md, origin: "" }, "eu", { delay: "9" })).toBe(
      "Adi: Media Distancia trena, Madrid helmuga duena, 9 minutu inguruko atzerapenarekin dabil. Barkatu eragozpenak.",
    );
  });
  it("a punto de salir, con y sin vía", () => {
    expect(renderTemplate(defaultTemplate("ready_to_depart", "en"), md, "en")).toBe("Standing at platform 2, Media Distancia to Madrid. It is about to depart.");
    expect(renderTemplate(defaultTemplate("ready_to_depart", "en"), { ...md, platform: "" }, "en")).toBe("Media Distancia to Madrid. It is about to depart.");
    expect(renderTemplate(defaultTemplate("ready_to_depart", "gl"), { ...md, platform: "" }, "gl")).toBe("Media Distancia con destino a Madrid, está a piques de saír.");
    expect(renderTemplate(defaultTemplate("ready_to_depart", "eu"), md, "eu")).toBe("2 bidean geldirik, Madrid helmuga duen Media Distancia trena irteteko zorian dago.");
  });
  it("aviso previo", () => {
    expect(renderTemplate(defaultTemplate("pre_departure", "en"), md, "en")).toBe("Media Distancia, from Jaén, to Madrid, platform 2, stopping at Alcázar de San Juan, Aranjuez.");
    expect(renderTemplate(defaultTemplate("pre_departure", "gl"), md, "gl")).toBe("Media Distancia, procedente de Jaén, con destino a Madrid, vía 2, con paradas en Alcázar de San Juan, Aranjuez.");
  });
});

describe("paradas en megafonía", () => {
  it("van separadas solo por comas", () => {
    const t = { type_name: "Media Distancia", destination: "Madrid", stops: ["Cuenca", "Requena", "Utiel"], platform: "1" };
    expect(renderTemplate("{stops_phrase}.", t, "es")).toBe("con paradas en Cuenca, Requena, Utiel.");
    expect(renderTemplate("{stops}", t, "ca")).toBe("Cuenca, Requena, Utiel");
  });
});

describe("salida inmediata sin aviso de billetes", () => {
  it("no se añade en salida inmediata, ni en larga distancia", () => {
    const md = { type_name: "Media Distancia", type_code: "MD" };
    const ave = { type_name: "AVE", type_code: "AVE" };
    expect(fareNotice(md, "imminent_departure", "es")).toBe("");
    expect(fareNotice(ave, "imminent_departure", "es")).toBe("");
    expect(fareNotice(ave, "ld_imminent_departure", "es")).toBe("");
    expect(fareNotice(md, "departures", "es")).not.toBe("");
  });
  it("el mensaje del estado lleva tipo, destino y vía", () => {
    const t = { type_name: "AVE", operator_name: "Renfe", destination: "Valencia", stops: [], platform: "3", sector: "A" };
    expect(renderTemplate(defaultTemplate("imminent_departure", "es"), t, "es")).toContain("salida inmediata");
    expect(renderTemplate(defaultTemplate("arriving", "es"), { ...t, origin: "Madrid" }, "es")).toBe(
      "AVE Renfe, procedente de Madrid, está efectuando su entrada por vía 3, sector A. Por su seguridad, manténganse alejados del borde del andén.",
    );
  });
});

describe("«Procedente de» de varios lugares", () => {
  it("une con la conjunción de cada idioma", () => {
    expect(joinPlaces(["Jaén", "Linares-Baeza"], "es")).toBe("Jaén y Linares-Baeza");
    expect(joinPlaces(["Jaén", "Irún"], "es")).toBe("Jaén e Irún");
    expect(joinPlaces(["Jaén", "Hierro"], "es")).toBe("Jaén y Hierro");
    expect(joinPlaces(["Girona", "Figueres", "Portbou"], "ca")).toBe("Girona, Figueres i Portbou");
    expect(joinPlaces(["Jaén", "Linares"], "en")).toBe("Jaén and Linares");
    expect(joinPlaces(["Ourense", "Vigo"], "gl")).toBe("Ourense e Vigo");
    expect(joinPlaces(["Irun", "Donostia"], "eu")).toBe("Irun eta Donostia");
    expect(joinPlaces(["Jaén"], "es")).toBe("Jaén");
  });
  it("la megafonía lo dice en lugar del origen", () => {
    const t = { type_name: "Media Distancia", type_code: "MD", origin: "Jaén", from_places: "Jaén; Linares-Baeza", destination: "Madrid", platform: "1" };
    expect(renderTemplate(defaultTemplate("delay", "es"), t, "es", { delay: "9" })).toContain("procedente de Jaén y Linares-Baeza, destino Madrid");
    expect(renderTemplate(defaultTemplate("delay", "es"), { ...t, from_places: "" }, "es", { delay: "9" })).toContain("procedente de Jaén, destino Madrid");
    expect(splitPlaces(" Jaén ,, Linares-Baeza\nAlcázar ")).toEqual(["Jaén", "Linares-Baeza", "Alcázar"]);
  });
});

describe("Rodalies y regionales de Catalunya en catalán y castellano", () => {
  const r4 = { type_name: "R4 Rodalies Barcelona", type_code: "R4", operator_name: "Renfe", destination: "Manresa", origin: "Sant Vicenç de Calders", platform: "3", sector: "A", scheduled_time: "10:00" };
  it("se dicen por su línea: «R4 Manresa, via 3.»", () => {
    expect(serviceLabel(r4, "ca")).toBe("R4");
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", r4), r4, "ca")).toBe("R4 Manresa, via 3.");
    expect(renderTemplate(getAnnouncementTemplate(null, "pre_departure", "ca", r4), r4, "ca")).toBe("R4 Manresa, via 3.");
  });
  it("en castellano igual, con «vía»: «R1 Mataró, vía 3.»", () => {
    const r1 = { type_name: "R1 Rodalies Barcelona", type_code: "R1", destination: "Mataró", platform: "3", scheduled_time: "10:00" };
    expect(serviceLabel(r1, "es")).toBe("R1");
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "es", r1), r1, "es")).toBe("R1 Mataró, vía 3.");
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", r1), r1, "ca")).toBe("R1 Mataró, via 3.");
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "es", { ...r1, platform: "" }), { ...r1, platform: "" }, "es")).toBe("R1 Mataró.");
  });
  it("sin vía no deja la coma suelta", () => {
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", { ...r4, platform: "" }), { ...r4, platform: "" }, "ca")).toBe("R4 Manresa.");
  });
  it("R2 Nord, regionales y sus siglas", () => {
    expect(catalanLine({ type_code: "R2N", type_name: "R2 Nord" })).toBe("R2 Nord");
    expect(catalanLine({ type_code: "R2S" })).toBe("R2 Sud");
    expect(catalanLine({ type_code: "R15", type_name: "Regional" })).toBe("R15");
    expect(catalanLine({ type_code: "RG1" })).toBe("RG1");
    expect(catalanLine({ type_code: "RL4" })).toBe("RL4");
    expect(catalanLine({ type_code: "C-3", type_name: "Cercanías València C-3" })).toBeNull();
    expect(catalanLine({ type_code: "MD" })).toBeNull();
  });
  it("en otros idiomas sigue como antes, y un texto personalizado manda", () => {
    expect(serviceLabel(r4, "va")).toBe("Rodalia");
    expect(serviceLabel(r4, "en")).toBe("Rodalies");
    expect(getAnnouncementTemplate(null, "departures", "en", r4)).toBe(defaultTemplate("departures", "en"));
    const custom = { announce_templates_map: JSON.stringify({ ca: { departures: "Propio {destination}" } }) };
    expect(getAnnouncementTemplate(custom as never, "departures", "ca", r4)).toBe("Propio {destination}");
  });
  it("las demás líneas de Rodalies de València y otros trenes no cambian", () => {
    const c3 = { type_name: "Cercanías València C-3", type_code: "C-3", destination: "Buñol", platform: "2", scheduled_time: "13:00" };
    expect(getAnnouncementTemplate(null, "departures", "ca", c3)).toBe(defaultTemplate("departures", "ca"));
  });
});

describe("«per Vilanova i la Geltrú» en Rodalies de Catalunya", () => {
  const r2 = { type_name: "R2 Sud", type_code: "R2S", destination: "Sant Vicenç de Calders", platform: "7", scheduled_time: "10:00", stops: ["Vilanova i la Geltrú"] };
  it("añade por dónde pasa el tren, en catalán y castellano", () => {
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", r2), r2, "ca")).toBe("R2 Sud Sant Vicenç de Calders, via 7, per Vilanova i la Geltrú.");
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "es", r2), r2, "es")).toBe("R2 Sud Sant Vicenç de Calders, vía 7, por Vilanova i la Geltrú.");
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", { ...r2, stops: ["Garraf", "Sitges", "Vilanova i la Geltrú"] }), { ...r2, stops: ["Garraf", "Sitges", "Vilanova i la Geltrú"] }, "ca"))
      .toBe("R2 Sud Sant Vicenç de Calders, via 7, per Garraf, Sitges, Vilanova i la Geltrú.");
  });
  it("sin paradas, o con demasiadas (para en todas), no las nombra ni las pregunta", () => {
    const none = { ...r2, stops: [] };
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", none), none, "ca")).toBe("R2 Sud Sant Vicenç de Calders, via 7.");
    const many = { ...r2, stops: ["A", "B", "C", "D", "E", "F"] };
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", many), many, "ca")).toBe("R2 Sud Sant Vicenç de Calders, via 7.");
    expect(placeholdersToAsk(getAnnouncementTemplate(null, "departures", "ca", none), none, "ca", "departures")).toEqual([]);
  });
  it("sin vía queda «per …» sin coma suelta", () => {
    const t = { ...r2, platform: "" };
    expect(renderTemplate(getAnnouncementTemplate(null, "departures", "ca", t), t, "ca")).toBe("R2 Sud Sant Vicenç de Calders, per Vilanova i la Geltrú.");
  });
});

describe("varios sectores, tren corto y tren accesible", () => {
  const t = { type_name: "Alvia", type_code: "ALVIA", operator_name: "Renfe", destination: "Madrid", platform: "3", sector: "A, B", scheduled_time: "10:00" };
  it("dice «sectores A y B» y deja «sector A» con uno solo", () => {
    expect(renderTemplate("vía {platform}, sector {sector}.", t, "es")).toBe("vía 3, sectores A y B.");
    expect(renderTemplate("vía {platform}, sector {sector}.", { ...t, sector: "A, B, C" }, "es")).toBe("vía 3, sectores A, B y C.");
    expect(renderTemplate("via {platform}, sector {sector}.", t, "ca")).toBe("via 3, sectors A i B.");
    expect(renderTemplate("Sector {sector}.", t, "en")).toBe("Sectors A and B.");
    expect(renderTemplate("{sector} sektorean", t, "eu")).toBe("A eta B sektoreetan");
    expect(renderTemplate("vía {platform}, sector {sector}.", { ...t, sector: "A" }, "es")).toBe("vía 3, sector A.");
    expect(renderTemplate("vía {platform}, sector {sector}.", { ...t, sector: "" }, "es")).toBe("vía 3.");
  });
  it("los avisos de tren corto y accesible, solo en los avisos que corresponden", () => {
    const flags = { ...t, short_train: 1, accessible: true };
    expect(trainFlagNotices(flags, "pre_departure", "es")).toEqual(["Tren corto.", "Tren accesible."]);
    expect(trainFlagNotices(flags, "pre_departure", "ca")).toEqual(["Tren curt.", "Tren accessible."]);
    expect(trainFlagNotices(flags, "imminent_departure", "es")).toHaveLength(1); // corto sí (seguridad), accesible no
    expect(trainFlagNotices(flags, "delay", "es")).toEqual([]);
    expect(trainFlagNotices(t, "pre_departure", "es")).toEqual([]);
    for (const lang of ["es", "ca", "va", "en", "fr", "eu", "gl"]) expect(trainFlagNotices(flags, "departures", lang)).toHaveLength(2);
    expect(trainFlagNotices({ ...t, short_train: 0 }, "departures", "ca")).toEqual([]);
  });
});

describe("estacionado en vía: «Estacionat en via 5, Rodalies destinació…, és a punt de sortir.»", () => {
  const r2 = { type_name: "R2 Sud Rodalies Barcelona", type_code: "R2S", destination: "Vilanova i la Geltrú", platform: "5", scheduled_time: "10:00" };
  it("dice el tipo («Rodalies» / «Cercanías»), no la línea, en todos los idiomas", () => {
    const say = (lang: string) => renderTemplate(getAnnouncementTemplate(null, "ready_to_depart", lang, r2), r2, lang);
    expect(say("ca")).toBe("Estacionat en via 5, Rodalies destinació Vilanova i la Geltrú, és a punt de sortir.");
    expect(say("es")).toBe("Estacionado en vía 5, Rodalies destino Vilanova i la Geltrú, está a punto de salir.");
    expect(say("va")).toBe("Estacionat en via 5, Rodalia destinació Vilanova i la Geltrú, està a punt d'eixir.");
    expect(say("en")).toBe("Standing at platform 5, Rodalies to Vilanova i la Geltrú. It is about to depart.");
    expect(say("gl")).toContain("Estacionado na vía 5");
    expect(say("fr")).toContain("Stationné voie 5");
    expect(say("eu")).toContain("5 bidean geldirik");
  });
  it("una copia guardada del texto anterior se actualiza sola", () => {
    const saved = { announce_templates_map: JSON.stringify({ ca: { ready_to_depart: "Estacionat a la via {platform}, tren {service} amb destinació {destination}. Efectuarà la seva sortida!" } }) };
    expect(getAnnouncementTemplate(saved as never, "ready_to_depart", "ca")).toBe(defaultTemplate("ready_to_depart", "ca"));
  });
});
