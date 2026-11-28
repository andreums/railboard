/**
 * Observaciones de los trenes generados.
 *
 * En los paneles reales la mayoría de trenes no lleva observación; cuando la
 * lleva, informa de algo concreto: el motivo de un retraso o supresión, obras
 * con transbordo por carretera, paradas que se omiten, composición del tren…
 * Las plantillas con {a}, {b}, {stop} y {dest} se rellenan con las paradas
 * reales del tren para que el aviso sea coherente con su recorrido.
 */

const SUPPORTED = new Set(["es", "ca", "en", "fr", "eu", "gl"]);
const normalizeLanguage = (value) => {
  const lang = String(value || "").toLowerCase().trim();
  return SUPPORTED.has(lang) ? lang : "es";
};

export const OBSERVATION_BANK = {
  es: {
    generic: [
      "Sin incidencias",
      "Servicio habitual",
      "Operación normal",
      "Material revisado",
      "Salida prevista según horario",
      "Servicio reforzado por demanda",
      "Tren con alta ocupación prevista",
      "Circulación con normalidad",
      "Servicio sin novedades",
      "Tren revisado y listo",
      "Personal a bordo completo",
      "Condiciones de viaje habituales",
      "Tren preparado para salida",
      "Conexiones garantizadas",
      "Servicio de temporada activo",
      "Refuerzo de personal en estación",
      "Tren con servicio de cafetería",
    ],
    service: [
      "Por trabajos de mantenimiento en la infraestructura",
      "Debido a obras en el corredor",
      "Servicio sujeto a regulación de tráfico",
      "Afectado por circulación densa en el tramo central",
      "Cambio puntual de material por necesidades operativas",
      "Parada reforzada en estaciones intermedias",
      "Por obras de modernización en la vía",
      "Servicio afectado por obras de electrificación",
      "Por renovación de catenaria en el trayecto",
      "Adaptación temporal por obras estacionales",
      "Por mejora de la accesibilidad en andenes",
      "Cambio de material rodante por mantenimiento programado",
      "Afectado por trabajos de señalización",
      "Por sustitución de traviesas en el tramo",
      "Desvío provisional por obras en la estación",
      "Por obras de soterramiento en el casco urbano",
    ],
    delay: [
      "Retraso por incidencia en la infraestructura",
      "Retraso por acumulación de tráfico ferroviario",
      "Retraso por avería de material",
      "Retraso por maniobras de regulación",
      "Demora por intervención técnica",
      "Retraso por incidencia en la catenaria",
      "Retraso por cruce de trenes en vía única",
      "Demora por operaciones de estacionamiento",
      "Retraso por revisión extraordinaria de seguridad",
      "Retraso por alta densidad de viajeros en origen",
      "Demora por procedimientos de seguridad en estación",
      "Retraso por incidencia en el sistema de bordo",
      "Demora por espera de correspondencia",
      "Retraso por baja visibilidad en el trayecto",
    ],
    platform: [
      "Se confirma vía asignada en panel",
      "Posible cambio de vía por regulación de tráfico",
      "Asignación de vía sujeta a última hora",
      "Vía confirmada por megafonía",
      "Cambio de vía por obras en andén contiguo",
      "Por obras en la vía habitual, acceso por andén alternativo",
      "Estacionamiento en vía provisional por eventos en la estación",
      "Compruebe el panel informativo para posible cambio de vía",
      "Vía asignada momentáneamente por operativa de tráfico",
    ],
    status: [
      "Embarque en curso por puertas 1-4",
      "Última llamada para viajeros con destino a bordo",
      "Puertas de acceso abiertas",
      "Personal de a bordo esperando en andén",
      "Tren listo para recibir viajeros",
      "Cancelado por incidencias técnicas",
      "Cancelado por condiciones meteorológicas adversas",
      "Cancelado por huelga en el sector",
      "Cancelado por obras de emergencia en la vía",
      "Transbordo organizado por carretera",
    ],
    info: [
      "Recuerden validar su billete antes de subir",
      "Atención al llegar a su destino por posible cambio de andén",
      "Mantengan su equipaje controlado en todo momento",
      "Próxima estación con correspondencia de metro",
      "Tren con espacio para bicicletas disponible",
      "Servicio de asistencia disponible para movilidad reducida",
      "Tren con zona de silencio en coches centrales",
      "Se ruega cedan el asiento a personas con movilidad reducida",
    ],
  },
  ca: {
    generic: [
      "Sense incidències",
      "Servei habitual",
      "Operació normal",
      "Material revisat",
      "Sortida prevista segons horari",
      "Servei reforçat per demanda",
      "Tren amb alta ocupació prevista",
      "Circulació amb normalitat",
      "Servei sense novetats",
      "Tren revisat i a punt",
      "Personal a bord complet",
      "Condicions de viatge habituals",
      "Tren preparat per a la sortida",
      "Connexions garantides",
      "Servei de temporada actiu",
      "Reforç de personal a l'estació",
    ],
    service: [
      "Per treballs de manteniment a la infraestructura",
      "A causa d'obres al corredor",
      "Servei sotmès a regulació de trànsit",
      "Afectat per circulació densa al tram central",
      "Canvi puntual de material per necessitats operatives",
      "Parada reforçada en estacions intermèdies",
      "Per obres de modernització a la via",
      "Servei afectat per obres d'electrificació",
      "Per renovació de catenària al trajecte",
      "Adaptació temporal per obres estacionals",
      "Per millora de l'accessibilitat als andanes",
      "Canvi de material rodant per manteniment programat",
      "Afectat per treballs de senyalització",
      "Desviament provisional per obres a l'estació",
    ],
    delay: [
      "Retard per incidència a la infraestructura",
      "Retard per acumulació de trànsit ferroviari",
      "Retard per avaria de material",
      "Retard per maniobres de regulació",
      "Demora per intervenció tècnica",
      "Retard per incidència a la catenària",
      "Retard per encreuament de trens en via única",
      "Demora per operacions d'estacionament",
      "Retard per revisió extraordinària de seguretat",
      "Retard per alta densitat de viatgers a l'origen",
      "Retard per incidència al sistema de bord",
      "Demora per espera de correspondència",
    ],
    platform: [
      "Via assignada confirmada al panell",
      "Possible canvi de via per regulació de trànsit",
      "Assignació de via subjecta a última hora",
      "Via confirmada per megafonia",
      "Canvi de via per obres a l'andana contigua",
      "Per obres a la via habitual, accés per andana alternativa",
      "Comproveu el panell informatiu per a possible canvi de via",
    ],
    status: [
      "Embarque en curs per portes 1-4",
      "Darrera crida per a viatgers amb destinació a bord",
      "Portes d'accés obertes",
      "Personal a bord esperant a l'andana",
      "Cancel·lat per incidències tècniques",
      "Cancel·lat per condicions meteorològiques adverses",
      "Cancel·lat per vaga al sector",
      "Transbord organitzat per carretera",
    ],
    info: [
      "Recordeu validar el vostre bitllet abans de pujar",
      "Mantingueu l'equipatge controlat en tot moment",
      "Tren amb espai per a bicicletes disponible",
      "Servei d'assistència disponible per a mobilitat reduïda",
      "Tren amb zona de silenci en cotxes centrals",
    ],
  },
  en: {
    generic: [
      "No incidents reported",
      "Normal service",
      "Operating as scheduled",
      "Rolling stock checked",
      "Departure expected on time",
      "Service reinforced due to demand",
      "High occupancy expected",
      "Service running smoothly",
      "Train ready for departure",
      "Full crew on board",
      "Standard travel conditions",
      "Seasonal service active",
      "All connections guaranteed",
    ],
    service: [
      "Maintenance work on the infrastructure",
      "Works along the corridor",
      "Service subject to traffic regulation",
      "Affected by heavy traffic on the central section",
      "Temporary rolling stock change for operational needs",
      "Extra intermediate stops in place",
      "Due to track modernisation works",
      "Electrification works affecting service",
      "Catenary renewal in progress",
      "Temporary adaptation for seasonal works",
      "Platform accessibility improvements underway",
      "Rolling stock change for scheduled maintenance",
    ],
    delay: [
      "Delay due to an infrastructure incident",
      "Delay due to rail traffic congestion",
      "Delay due to rolling stock failure",
      "Delay due to traffic management",
      "Delay due to technical intervention",
      "Delay due to a catenary fault",
      "Delay due to single-track crossing operations",
      "Delay due to extraordinary safety inspection",
      "Delay due to high passenger density at origin",
      "Delay due to on-board system fault",
      "Delay waiting for connecting service",
    ],
    platform: [
      "Platform assignment confirmed on the board",
      "Possible platform change due to traffic regulation",
      "Platform assignment may change at short notice",
      "Platform confirmed via announcement",
      "Platform change due to works on adjacent platform",
      "Check information boards for possible platform change",
      "Temporary platform due to station events",
    ],
    status: [
      "Boarding in progress via gates 1-4",
      "Final call for passengers",
      "Boarding gates open",
      "Train crew waiting on platform",
      "Cancelled due to technical issues",
      "Cancelled due to adverse weather conditions",
      "Cancelled due to strike action",
      "Coach transfer organised",
    ],
    info: [
      "Please validate your ticket before boarding",
      "Keep your luggage with you at all times",
      "Next station with underground connection",
      "Bicycle storage available on this service",
      "Assistance available for reduced mobility",
      "Silent zone carriages available",
    ],
  },
  fr: {
    generic: [
      "Aucun incident signalé",
      "Service normal",
      "Exploitation conforme à l'horaire",
      "Matériel vérifié",
      "Départ prévu à l'heure",
      "Service renforcé en fonction de la demande",
      "Fort taux d'occupation attendu",
      "Circulation normale",
      "Train prêt pour le départ",
      "Équipage complet à bord",
      "Service saisonnier actif",
      "Correspondances garanties",
    ],
    service: [
      "Travaux de maintenance sur l'infrastructure",
      "Chantiers sur le corridor",
      "Service soumis à régulation du trafic",
      "Trafic dense sur la section centrale",
      "Changement ponctuel de matériel pour besoins d'exploitation",
      "Arrêts intermédiaires renforcés",
      "Travaux de modernisation de la voie",
      "Travaux d'électrification en cours",
      "Renouvellement de la caténaire",
      "Adaptation temporaire pour travaux saisonniers",
      "Amélioration de l'accessibilité des quais",
    ],
    delay: [
      "Retard dû à un incident d'infrastructure",
      "Retard dû à la congestion ferroviaire",
      "Retard dû à une panne de matériel",
      "Retard dû à une régulation du trafic",
      "Retard dû à une intervention technique",
      "Retard dû à un incident de caténaire",
      "Retard dû au croisement sur voie unique",
      "Retard dû à un contrôle de sécurité extraordinaire",
      "Retard dû à une forte affluence au départ",
      "Retard pour attente de correspondance",
    ],
    platform: [
      "Voie attribuée confirmée sur le panneau",
      "Changement de voie possible selon la régulation",
      "Attribution de voie susceptible de changer à la dernière minute",
      "Voie confirmée par haut-parleur",
      "Changement de voie pour travaux sur quai adjacent",
      "Consultez le panneau pour un éventuel changement de voie",
    ],
    status: [
      "Embarquement en cours portes 1-4",
      "Dernier appel pour les voyageurs",
      "Portes d'accès ouvertes",
      "Personnel à bord attendant en quai",
      "Annulé pour raisons techniques",
      "Annulé en raison des conditions météorologiques",
      "Annulé pour grève dans le secteur",
      "Transfert par car organisé",
    ],
    info: [
      "Pensez à valider votre billet avant de monter",
      "Surveillez vos bagages en tout temps",
      "Prochain gare avec correspondance métro",
      "Espace vélo disponible à bord",
      "Assistance disponible pour mobilité réduite",
    ],
  },
  eu: {
    generic: [
      "Ez da gorabeherarik jakinarazi",
      "Zerbitzu arrunta",
      "Ordutegiaren arabera martxan",
      "Materiala berrikusita",
      "Irteera orduz espero da",
      "Eskariagatik zerbitzu indartua",
      "Gaitasun handia espero da",
      "Zirkulazio normala",
      "Treina prest irteerarako",
      "Langile osoa treinean",
      "Sasoiko zerbitzua aktibatuta",
      "Konexioak bermatuta",
    ],
    service: [
      "Azpiegiturako mantentze lanengatik",
      "Korridorean obrak daudelako",
      "Zirkulazioaren erregulaziopean",
      "Erdiko tarteko zirkulazio trinkoak eraginda",
      "Eragiketa beharretarako material aldaketa puntuala",
      "Tarteko geltokietan geldialdi indartuak",
      "Bidean modernizazio lanengatik",
      "Elektrifikazio lanek zerbitzuan eraginda",
      "Katenaria berritze lanak",
      "Aldi baterako egokitzapena sasoiko lanengatik",
    ],
    delay: [
      "Atzerapena azpiegiturako gorabeheragatik",
      "Atzerapena tren trafikoaren pilaketagatik",
      "Atzerapena materialaren matxuragatik",
      "Atzerapena trafikoaren erregulazioagatik",
      "Atzerapena esku-hartze teknikoagatik",
      "Atzerapena katenariako matxuragatik",
      "Atzerapena bide bakarreko gurutzatzeagatik",
      "Atzerapena segurtasun ikuskapenagatik",
      "Atzerapena jatorrian bidaiari dentsitate handiagatik",
      "Atzerapena barneko sistemaren matxuragatik",
    ],
    platform: [
      "Esleitutako nasaren baieztapena panelean",
      "Nasaren aldaketa posiblea trafikoaren arabera",
      "Nasa azken unean alda daiteke",
      "Nasa baieztatua megafonia bidez",
      "Nasa aldaketa ondoko nasako obrengatik",
      "Egiaztatu informazio panela nasa aldaketa posibleagatik",
    ],
    status: [
      "Ontziratzea martxan 1-4 ateetatik",
      "Azken deia bidaiarientzat",
      "Sarbide ateak irekita",
      "Treineko langileak nasan itxaroten",
      "Bertan behera utzia arrazoi teknikoengatik",
      "Bertan behera utzia eguraldi txarrarengatik",
      "Bertan behera utzia grebarengatik",
      "Autobusez transbordoa antolatuta",
    ],
    info: [
      "Txartela balidatu igo aurretik",
      "Ekipajea uneoro kontrolpean eduki",
      "Hurrengo geltokia metrorako konexioarekin",
      "Bizikleta lekua eskuragarri treinean",
      "Mugikortasun urrikoentzako laguntza eskuragarri",
    ],
  },
  gl: {
    generic: [
      "Sen incidencias",
      "Servizo habitual",
      "Operación normal",
      "Material revisado",
      "Saída prevista segundo horario",
      "Servizo reforzado por demanda",
      "Alta ocupación prevista",
      "Circulación con normalidade",
      "Servizo sen novidades",
      "Tren preparado para a saída",
      "Persoal a bordo completo",
      "Condicións de viaxe habituais",
      "Servizo de tempada activo",
      "Reforzo de personal na estación",
    ],
    service: [
      "Por traballos de mantemento na infraestrutura",
      "Debido a obras no corredor",
      "Servizo suxeito a regulación de tráfico",
      "Afectado por circulación densa no tramo central",
      "Cambio puntual de material por necesidades operativas",
      "Parada reforzada en estacións intermedias",
      "Por obras de modernización na vía",
      "Servizo afectado por obras de electrificación",
      "Por renovación de catenaria no traxecto",
      "Adaptación temporal por obras estacionais",
      "Cambio de material rodante por mantemento programado",
      "Desvío provisional por obras na estación",
    ],
    delay: [
      "Retraso por incidencia na infraestrutura",
      "Retraso por acumulación de tráfico ferroviario",
      "Retraso por avaría de material",
      "Retraso por manobras de regulación",
      "Demora por intervención técnica",
      "Retraso por incidencia na catenaria",
      "Retraso por cruce de trens en vía única",
      "Demora por operacións de estacionamento",
      "Retraso por revisión extraordinaria de seguridade",
      "Retraso por alta densidade de viaxeiros na orixe",
      "Retraso por incidencia no sistema de a bordo",
    ],
    platform: [
      "Vía asignada confirmada no panel",
      "Posible cambio de vía por regulación de tráfico",
      "A asignación de vía pode mudar á última hora",
      "Vía confirmada por megafonía",
      "Cambio de vía por obras no andén contiguo",
      "Por obras na vía habitual, acceso por andén alternativo",
      "Comprobe o panel informativo para posible cambio de vía",
    ],
    status: [
      "Embarque en curso polas portas 1-4",
      "Última chamada para viaxeiros con destino a bordo",
      "Portas de acceso abertas",
      "Persoal de a bordo esperando no andén",
      "Cancelado por incidencias técnicas",
      "Cancelado por condicións meteorolóxicas adversas",
      "Cancelado por folga no sector",
      "Transbordo organizado por estrada",
    ],
    info: [
      "Lembren validar o seu billete antes de subir",
      "Manteñan a súa equipaxe controlada en todo momento",
      "Vindeira estación con correspondencia de metro",
      "Tren con espazo para bicicletas dispoñible",
      "Servizo de asistencia dispoñible para mobilidade reducida",
    ],
  },
};

// ── Motivos adicionales ────────────────────────────────────────────────────
const EXTRA = {
  es: {
    delay: [
      "Retraso por incidencia en un paso a nivel",
      "Retraso por la presencia de personas en la vía",
      "Retraso por un tren averiado que le precede",
      "Retraso por limitación temporal de velocidad",
      "Retraso por la llegada tardía del material",
      "Retraso por condiciones meteorológicas adversas",
      "Retraso por incidencia en un tren de mercancías",
      "Retraso por espera de personal de conducción",
      "Retraso por incendio en las inmediaciones de la vía",
      "Retraso por sustracción de cable en la infraestructura",
      "Retraso por desprendimiento de piedras en la vía",
      "Retraso por incidencia en el control de tráfico centralizado",
      "Retraso por animales en la vía",
      "Retraso por asistencia sanitaria a un viajero",
    ],
    cancel: [
      "Suprimido por falta de material",
      "Suprimido por obras programadas",
      "Suprimido por incidencia en la infraestructura",
      "Suprimido por falta de personal de conducción",
      "Suprimido por condiciones meteorológicas adversas",
      "Servicio sustituido por autobús",
      "Suprimido. Los viajeros pueden utilizar el siguiente tren",
    ],
    service: [
      "Tren con plazas limitadas",
      "Composición doble",
      "Tren con reserva de plaza obligatoria",
      "Admite bicicletas sin reserva",
      "Accesible para personas con movilidad reducida",
    ],
    route: [
      "Por obras, trayecto por carretera entre {a} y {b}",
      "No efectúa parada en {stop}",
      "Efectúa parada adicional en {stop}",
      "Viajeros con destino {stop}: coches delanteros",
      "Composición doble: solo los coches delanteros continúan a {dest}",
      "En {stop}, transbordo a autobús hasta {dest}",
    ],
  },
  ca: {
    delay: [
      "Retard per incidència en un pas a nivell",
      "Retard per la presència de persones a la via",
      "Retard per un tren avariat que el precedeix",
      "Retard per limitació temporal de velocitat",
      "Retard per l'arribada tardana del material",
      "Retard per condicions meteorològiques adverses",
      "Retard per sostracció de cable a la infraestructura",
      "Retard per despreniment de pedres a la via",
      "Retard per assistència sanitària a un viatger",
    ],
    cancel: [
      "Suprimit per manca de material",
      "Suprimit per obres programades",
      "Suprimit per incidència a la infraestructura",
      "Suprimit per manca de personal de conducció",
      "Servei substituït per autobús",
    ],
    service: [
      "Tren amb places limitades",
      "Composició doble",
      "Admet bicicletes sense reserva",
    ],
    route: [
      "Per obres, trajecte per carretera entre {a} i {b}",
      "No efectua parada a {stop}",
      "Efectua parada addicional a {stop}",
      "Viatgers amb destinació {stop}: cotxes davanters",
      "A {stop}, transbord a autobús fins a {dest}",
    ],
  },
  en: {
    delay: [
      "Delayed due to a level crossing incident",
      "Delayed due to people on the track",
      "Delayed due to a failed train ahead",
      "Delayed due to a temporary speed restriction",
      "Delayed due to late arrival of the rolling stock",
      "Delayed due to adverse weather",
      "Delayed due to cable theft",
      "Delayed due to a passenger requiring medical assistance",
    ],
    cancel: [
      "Cancelled due to lack of rolling stock",
      "Cancelled due to planned engineering works",
      "Cancelled due to an infrastructure incident",
      "Cancelled due to driver shortage",
      "Replaced by bus service",
    ],
    service: [
      "Limited seating",
      "Double formation",
      "Bicycles allowed without reservation",
    ],
    route: [
      "Engineering works: replacement bus between {a} and {b}",
      "Does not stop at {stop}",
      "Additional stop at {stop}",
      "Passengers for {stop}: front coaches",
      "At {stop}, change to bus for {dest}",
    ],
  },
};

for (const [lang, groups] of Object.entries(EXTRA)) {
  const target = OBSERVATION_BANK[lang];
  if (!target) continue;
  for (const [group, phrases] of Object.entries(groups)) {
    target[group] = [...(target[group] || []), ...phrases];
  }
}

/** Probabilidad de que un tren lleve observación, según su estado. */
export const OBSERVATION_CHANCE = {
  Scheduled: 0.15,
  Boarding: 0.2,
  Delayed: 0.55,
  Cancelled: 0.6,
};

const CANCEL_HINTS = ["cancel", "anul", "suprim", "bertan behera", "ezeztat"];

/** Rellena una plantilla con paradas reales; devuelve "" si no hay datos suficientes. */
function fillTemplate(template, { stops, destination }, rng) {
  const list = (stops || []).filter(Boolean);
  const needsPair = template.includes("{a}") || template.includes("{b}");
  const needsStop = template.includes("{stop}");
  const needsDest = template.includes("{dest}");
  if (needsPair && list.length < 2) return "";
  if (needsStop && list.length < 1) return "";
  if (needsDest && !destination) return "";

  let text = template;
  if (needsPair) {
    // Tramo final del recorrido, como suelen ser los transbordos por obras
    const i = Math.floor(rng() * (list.length - 1));
    text = text.replace("{a}", list[i]).replace("{b}", destination && rng() < 0.5 ? destination : list[i + 1]);
  }
  if (needsStop) text = text.replace("{stop}", list[Math.floor(rng() * list.length)]);
  if (needsDest) text = text.replace("{dest}", destination);
  return text;
}

/**
 * Elige la observación de un tren (o "" si no lleva).
 * @param {{ language?: string, status?: string, stops?: string[], destination?: string, rng?: () => number }} opts
 */
export function pickObservation({ language, status, stops = [], destination = "", rng = Math.random } = {}) {
  const bank = OBSERVATION_BANK[normalizeLanguage(language)] || OBSERVATION_BANK.es;
  const pick = (list) => (Array.isArray(list) && list.length ? list[Math.floor(rng() * list.length)] : "");

  const chance = OBSERVATION_CHANCE[status] ?? OBSERVATION_CHANCE.Scheduled;
  if (rng() >= chance) return "";

  if (status === "Delayed") return pick(bank.delay);

  if (status === "Cancelled") {
    const fromStatus = (bank.status || []).filter((s) => CANCEL_HINTS.some((h) => s.toLowerCase().includes(h)));
    return pick([...(bank.cancel || []), ...fromStatus]) || pick(bank.service);
  }

  if (status === "Boarding") return pick([...(bank.platform || []), ...(bank.info || [])]);

  // Programados: 40 % avisos ligados al recorrido (si hay paradas), resto
  // información útil. Nunca frases de relleno tipo "Sin incidencias".
  if (bank.route?.length && rng() < 0.4) {
    const text = fillTemplate(pick(bank.route), { stops, destination }, rng);
    if (text) return text;
  }
  return pick([...(bank.service || []), ...(bank.platform || []), ...(bank.info || [])]);
}
