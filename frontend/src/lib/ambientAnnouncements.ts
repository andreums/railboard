/**
 * Avisos generales aleatorios de estación, andén y obras/incidencias (no dependen de ningún tren).
 * La megafonía automática los reparte de vez en cuando, sin repetir el último.
 */
export type AmbientScope = "platform" | "station" | "works";
export type AmbientLang = "es" | "ca" | "en" | "fr" | "eu" | "gl";

export type AmbientMsg = { id: string; scope: AmbientScope; text: Partial<Record<AmbientLang, string>>; custom?: boolean };
type Msg = AmbientMsg;

/**
 * Textos de los avisos aleatorios de un display: los de serie se pueden editar (por idioma) o
 * desactivar, y se pueden añadir avisos propios. Se guarda en la configuración del display.
 */
export type AmbientTexts = {
  custom?: { id: string; scope: AmbientScope; text: Partial<Record<AmbientLang, string>> }[];
  edits?: Record<string, { text?: Partial<Record<AmbientLang, string>>; off?: boolean }>;
};

export const AMBIENT_LANGS: AmbientLang[] = ["es", "ca", "en", "fr", "eu", "gl"];

export const AMBIENT_MESSAGES: (Msg & { text: Record<AmbientLang, string> })[] = [
  {
    id: "yellow-line", scope: "platform",
    text: {
      es: "Por su seguridad, manténgase detrás de la línea amarilla.",
      ca: "Per la seva seguretat, mantingui's darrere de la línia groga.",
      en: "For your safety, please stand behind the yellow line.",
      fr: "Pour votre sécurité, veuillez rester derrière la ligne jaune.",
      eu: "Zure segurtasunerako, mesedez, egon lerro horiaren atzean.",
      gl: "Pola súa seguridade, manteña a distancia detrás da liña amarela.",
    },
  },
  {
    id: "wait-stop", scope: "platform",
    text: {
      es: "Espere a que el tren se detenga por completo antes de acercarse a las puertas.",
      ca: "Esperi que el tren s'aturi completament abans d'apropar-se a les portes.",
      en: "Please wait until the train has come to a complete stop before approaching the doors.",
      fr: "Veuillez attendre l'arrêt complet du train avant de vous approcher des portes.",
      eu: "Mesedez, itxaron trena guztiz gelditu arte ateetara hurbildu aurretik.",
      gl: "Agarde a que o tren se deteña por completo antes de achegarse ás portas.",
    },
  },
  {
    id: "let-exit", scope: "platform",
    text: {
      es: "Permita salir antes de entrar. Gracias por su colaboración.",
      ca: "Deixi sortir abans d'entrar. Gràcies per la seva col·laboració.",
      en: "Please let passengers off the train before boarding. Thank you.",
      fr: "Laissez descendre les voyageurs avant de monter. Merci de votre coopération.",
      eu: "Utzi irteten sartu aurretik. Eskerrik asko zure lankidetzagatik.",
      gl: "Permita saír antes de entrar. Grazas pola súa colaboración.",
    },
  },
  {
    id: "gap", scope: "platform",
    text: {
      es: "Atención al hueco entre el tren y el andén.",
      ca: "Atenció a l'espai entre el tren i l'andana.",
      en: "Mind the gap between the train and the platform.",
      fr: "Attention à l'espace entre le train et le quai.",
      eu: "Kontuz trenaren eta andenaren arteko hutsunearekin.",
      gl: "Atención ao oco entre o tren e o andén.",
    },
  },
  {
    id: "no-tracks", scope: "platform",
    text: {
      es: "Atención: no crucen las vías. Si han de cambiar de andén, utilicen los pasos habilitados.",
      ca: "Atenció: no creuin les vies. Si han de canviar d'andana, utilitzin els passos habilitats.",
      en: "Attention please: do not cross the tracks. If you need to change platforms, please use the designated crossings.",
      fr: "Il est interdit de traverser les voies. Utilisez les passages prévus.",
      eu: "Adi: ez gurutzatu trenbideak. Andenez aldatu behar baduzue, erabili gaitutako pasabideak.",
      gl: "Atención: non crucen as vías. Se teñen que cambiar de andén, utilicen os pasos habilitados.",
    },
  },
  {
    id: "children", scope: "platform",
    text: {
      es: "Vigile a los niños y no los deje correr por el andén.",
      ca: "Vigili els nens i no els deixi córrer per l'andana.",
      en: "Please keep a close eye on children and do not let them run on the platform.",
      fr: "Surveillez vos enfants et ne les laissez pas courir sur le quai.",
      eu: "Zaindu haurrak eta ez utzi andenean korrika egiten.",
      gl: "Vixíe aos nenos e non os deixe correr polo andén.",
    },
  },
  {
    id: "luggage", scope: "station",
    text: {
      es: "Se ruega no dejar el equipaje desatendido. Cualquier objeto abandonado será retirado por seguridad.",
      ca: "Es prega no deixar l'equipatge desatès. Qualsevol objecte abandonat serà retirat per seguretat.",
      en: "Please do not leave your luggage unattended. Any abandoned item will be removed for security reasons.",
      fr: "Veuillez ne pas laisser vos bagages sans surveillance. Tout objet abandonné sera retiré pour des raisons de sécurité.",
      eu: "Mesedez, ez utzi poltsa zaindu gabe. Utzitako edozein objektu segurtasunagatik kenduko da.",
      gl: "Rógase non deixar o equipaxe desatendido. Calquera obxecto abandonado será retirado por seguridade.",
    },
  },
  {
    id: "tickets", scope: "station",
    text: {
      es: "Se recuerda a los viajeros que deben conservar su billete hasta la salida de la estación.",
      ca: "Es recorda als viatgers que han de conservar el bitllet fins a la sortida de l'estació.",
      en: "Passengers are reminded to keep their ticket until they leave the station.",
      fr: "Nous rappelons aux voyageurs qu'ils doivent conserver leur billet jusqu'à la sortie de la gare.",
      eu: "Bidaiariei gogoratzen zaie txartela gorde behar dutela geltokitik irten arte.",
      gl: "Lémbrase aos viaxeiros que deben conservar o billete ata a saída da estación.",
    },
  },
  {
    id: "info", scope: "station",
    text: {
      es: "Si necesita información o ayuda, diríjase al personal de la estación o al punto de atención al viajero.",
      ca: "Si necessita informació o ajuda, adreci's al personal de l'estació o al punt d'atenció al viatger.",
      en: "If you need information or assistance, please speak to station staff or visit the customer service point.",
      fr: "Si vous avez besoin d'informations ou d'aide, adressez-vous au personnel de la gare ou au point d'accueil.",
      eu: "Informazioa edo laguntza behar baduzu, jo ezazu geltokiko langilearengana edo bidaiarien arreta gunera.",
      gl: "Se precisa información ou axuda, diríxase ao persoal da estación ou ao punto de atención ao viaxeiro.",
    },
  },
  {
    id: "pickpockets", scope: "station",
    text: {
      es: "Cuide de sus pertenencias personales y esté atento a posibles hurtos en la estación.",
      ca: "Tingui cura de les seves pertinences personals i estigui atent a possibles furts a l'estació.",
      en: "Please keep an eye on your belongings and beware of pickpockets in the station.",
      fr: "Surveillez vos effets personnels et méfiez-vous des pickpockets dans la gare.",
      eu: "Zaindu zure gauzak eta kontuz poltsikoak husten dituztenekin geltokian.",
      gl: "Coide das súas pertenzas persoais e estea atento a posibles furtos na estación.",
    },
  },
  {
    id: "mobility", scope: "station",
    text: {
      es: "Las personas con movilidad reducida pueden solicitar asistencia en el punto de atención al viajero.",
      ca: "Les persones amb mobilitat reduïda poden sol·licitar assistència al punt d'atenció al viatger.",
      en: "Passengers with reduced mobility can request assistance at the customer service point.",
      fr: "Les personnes à mobilité réduite peuvent demander de l'aide au point d'accueil.",
      eu: "Mugikortasun murriztua duten pertsonek laguntza eskatu dezakete bidaiarien arreta gunean.",
      gl: "As persoas con mobilidade reducida poden solicitar asistencia no punto de atención ao viaxeiro.",
    },
  },
  {
    id: "smoking", scope: "station",
    text: {
      es: "Está prohibido fumar y vapear en todas las instalaciones de la estación, andenes incluidos.",
      ca: "Està prohibit fumar i vapejar a totes les instal·lacions de l'estació, andanes incloses.",
      en: "Smoking and vaping are prohibited throughout the station facilities, including the platforms.",
      fr: "Il est interdit de fumer et de vapoter dans toutes les installations de la gare, quais compris.",
      eu: "Debekatuta dago erretzea eta vapeatzea geltokiko instalazio guztietan, andenak barne.",
      gl: "Está prohibido fumar e vapear en todas as instalacións da estación, andeis incluídos.",
    },
  },
  {
    id: "ticket-required", scope: "station",
    text: {
      es: "Es obligatorio disponer de billete válido para acceder a los andenes y viajar en tren.",
      ca: "És obligatori disposar de bitllet vàlid per accedir a les andanes i viatjar en tren.",
      en: "A valid ticket is required to access the platforms and travel by train.",
      fr: "Un billet valide est obligatoire pour accéder aux quais et voyager en train.",
      eu: "Nahitaezkoa da baliozko txartela edukitzea andenetara sartzeko eta trenez bidaiatzeko.",
      gl: "É obrigatorio dispoñer de billete válido para acceder aos andeis e viaxar en tren.",
    },
  },
  {
    id: "thanks", scope: "station",
    text: {
      es: "Gracias por viajar en tren. Les deseamos un buen viaje.",
      ca: "Gràcies per viatjar en tren. Els desitgem un bon viatge.",
      en: "Thank you for travelling by train. We wish you a pleasant journey.",
      fr: "Merci de voyager en train. Nous vous souhaitons un bon voyage.",
      eu: "Eskerrik asko trenez bidaiatzeagatik. Bidaia ona izan dezazuela.",
      gl: "Grazas por viaxar en tren. Desexámoslles unha boa viaxe.",
    },
  },
  // ── Obras e incidencias (estilo ADIF) ─────────────────────────────────────
  {
    id: "works-station", scope: "works",
    text: {
      es: "Atención: debido a las obras que se están realizando en la estación, rogamos presten atención a la señalización provisional. Disculpen las molestias.",
      ca: "Atenció: a causa de les obres que s'estan fent a l'estació, preguem que parin atenció a la senyalització provisional. Disculpin les molèsties.",
      en: "Attention please: due to works in progress at the station, please follow the temporary signs. We apologise for any inconvenience.",
      fr: "Votre attention s'il vous plaît: en raison de travaux dans la gare, veuillez suivre la signalisation provisoire. Veuillez nous excuser pour la gêne occasionnée.",
      eu: "Adi: geltokian egiten ari diren obrak direla eta, mesedez, jarraitu behin-behineko seinaleei. Barkatu eragozpenak.",
      gl: "Atención: debido ás obras que se están a realizar na estación, rogamos presten atención á sinalización provisional. Desculpen as molestias.",
    },
  },
  {
    id: "works-access", scope: "works",
    text: {
      es: "Atención: por obras, el acceso a los andenes se realiza por el paso provisional habilitado. Sigan las indicaciones del personal de la estación.",
      ca: "Atenció: per obres, l'accés a les andanes es fa pel pas provisional habilitat. Segueixin les indicacions del personal de l'estació.",
      en: "Attention please: due to works, access to the platforms is via the temporary walkway. Please follow the instructions of station staff.",
      fr: "Votre attention s'il vous plaît: en raison de travaux, l'accès aux quais se fait par le passage provisoire. Veuillez suivre les indications du personnel de la gare.",
      eu: "Adi: obrak direla eta, andenetarako sarbidea behin-behineko pasabidetik egiten da. Jarraitu geltokiko langileen argibideei.",
      gl: "Atención: por obras, o acceso aos andeis realízase polo paso provisional habilitado. Sigan as indicacións do persoal da estación.",
    },
  },
  {
    id: "lift-out", scope: "works",
    text: {
      es: "Atención: les informamos de que el ascensor de la estación se encuentra temporalmente fuera de servicio. Si necesitan ayuda, diríjanse al personal de la estación. Disculpen las molestias.",
      ca: "Atenció: els informem que l'ascensor de l'estació està temporalment fora de servei. Si necessiten ajuda, adrecin-se al personal de l'estació. Disculpin les molèsties.",
      en: "Attention please: the station lift is temporarily out of service. If you need assistance, please contact station staff. We apologise for any inconvenience.",
      fr: "Votre attention s'il vous plaît: l'ascenseur de la gare est temporairement hors service. Pour toute aide, adressez-vous au personnel de la gare. Veuillez nous excuser pour la gêne occasionnée.",
      eu: "Adi: geltokiko igogailua aldi baterako zerbitzutik kanpo dago. Laguntza behar baduzue, jo geltokiko langileengana. Barkatu eragozpenak.",
      gl: "Atención: informámoslles de que o ascensor da estación está temporalmente fóra de servizo. Se precisan axuda, diríxanse ao persoal da estación. Desculpen as molestias.",
    },
  },
  {
    id: "escalator-out", scope: "works",
    text: {
      es: "Atención: las escaleras mecánicas se encuentran temporalmente fuera de servicio. Rogamos utilicen las escaleras fijas. Disculpen las molestias.",
      ca: "Atenció: les escales mecàniques estan temporalment fora de servei. Preguem que facin servir les escales fixes. Disculpin les molèsties.",
      en: "Attention please: the escalators are temporarily out of service. Please use the stairs. We apologise for any inconvenience.",
      fr: "Votre attention s'il vous plaît: les escaliers mécaniques sont temporairement hors service. Veuillez utiliser les escaliers fixes. Veuillez nous excuser pour la gêne occasionnée.",
      eu: "Adi: eskailera mekanikoak aldi baterako zerbitzutik kanpo daude. Mesedez, erabili eskailera finkoak. Barkatu eragozpenak.",
      gl: "Atención: as escaleiras mecánicas están temporalmente fóra de servizo. Rogamos utilicen as escaleiras fixas. Desculpen as molestias.",
    },
  },
  {
    id: "bus-replacement", scope: "works",
    text: {
      es: "Atención: por obras en la infraestructura, algunos trenes se sustituyen por autobús en parte de su recorrido. Consulten los horarios en los paneles informativos y en el punto de atención al viajero.",
      ca: "Atenció: per obres a la infraestructura, alguns trens se substitueixen per autobús en part del recorregut. Consultin els horaris als panells informatius i al punt d'atenció al viatger.",
      en: "Attention please: due to engineering works, some trains are replaced by buses for part of their journey. Please check the timetables on the information screens and at the customer service point.",
      fr: "Votre attention s'il vous plaît: en raison de travaux sur la voie, certains trains sont remplacés par des autocars sur une partie de leur parcours. Consultez les horaires sur les écrans d'information et au point d'accueil.",
      eu: "Adi: azpiegiturako obrak direla eta, tren batzuk autobusez ordezkatzen dira ibilbidearen zati batean. Kontsultatu ordutegiak informazio-pantailetan eta bidaiariaren arreta-gunean.",
      gl: "Atención: por obras na infraestrutura, algúns trens substitúense por autobús en parte do seu percorrido. Consulten os horarios nos paneis informativos e no punto de atención ao viaxeiro.",
    },
  },
  {
    id: "incident-delays", scope: "works",
    text: {
      es: "Atención: les informamos de que, por una incidencia en la infraestructura, el tráfico de trenes se encuentra ralentizado. Por este motivo, los trenes pueden permanecer detenidos más tiempo de lo habitual y ver incrementado su tiempo de recorrido.",
      ca: "Atenció: els informem que, per una incidència a la infraestructura, el trànsit de trens es troba ralentit. Per aquest motiu, els trens poden romandre aturats més temps de l'habitual i veure incrementat el seu temps de recorregut.",
      en: "Attention please: due to an infrastructure incident, train traffic is running slowly. Trains may be held longer than usual and journey times may increase.",
      fr: "Votre attention s'il vous plaît: en raison d'un incident sur l'infrastructure, la circulation des trains est ralentie. Les trains peuvent stationner plus longtemps que d'habitude et les temps de parcours peuvent augmenter.",
      eu: "Adi: azpiegituran izandako gorabehera baten ondorioz, trenen zirkulazioa moteldu egin da. Horregatik, trenak ohi baino denbora gehiago egon daitezke geldirik eta bidaia-denbora luzatu egin daiteke.",
      gl: "Atención: informámoslles de que, por unha incidencia na infraestrutura, o tráfico de trens está ralentizado. Por este motivo, os trens poden permanecer detidos máis tempo do habitual e ver incrementado o seu tempo de percorrido.",
    },
  },
  {
    id: "incident-info", scope: "works",
    text: {
      es: "Atención: ante cualquier incidencia en la circulación, les mantendremos informados por megafonía y en los paneles de la estación.",
      ca: "Atenció: davant de qualsevol incidència en la circulació, els mantindrem informats per megafonia i als panells de l'estació.",
      en: "Attention please: in the event of any service disruption, we will keep you informed through announcements and on the station screens.",
      fr: "Votre attention s'il vous plaît: en cas d'incident de circulation, nous vous tiendrons informés par annonces sonores et sur les écrans de la gare.",
      eu: "Adi: zirkulazioan edozein gorabehera izanez gero, megafoniaz eta geltokiko pantailetan emango dizuegu horren berri.",
      gl: "Atención: ante calquera incidencia na circulación, manterémolos informados por megafonía e nos paneis da estación.",
    },
  },
];

export const RANDOM_ANNOUNCE_DEFAULT_MINUTES = 10;
export const RANDOM_ANNOUNCE_MIN_MINUTES = 1;
export const RANDOM_ANNOUNCE_MAX_MINUTES = 120;

export const normalizeMinutes = (value: unknown): number => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return RANDOM_ANNOUNCE_DEFAULT_MINUTES;
  return Math.min(RANDOM_ANNOUNCE_MAX_MINUTES, Math.max(RANDOM_ANNOUNCE_MIN_MINUTES, n));
};

export const toLang = (lang: string): AmbientLang => (lang === "va" ? "ca" : (["es", "ca", "en", "fr", "eu", "gl"].includes(lang) ? (lang as AmbientLang) : "es"));

/**
 * Avisos que suenan en un display: los de serie con sus ediciones (un texto vacío deja el original),
 * sin los desactivados, y detrás los propios.
 */
export function ambientMessages(texts?: AmbientTexts | null): Msg[] {
  const edits = texts?.edits || {};
  const builtIn = AMBIENT_MESSAGES.filter((m) => !edits[m.id]?.off).map((m) => {
    const own = edits[m.id]?.text || {};
    const text = { ...m.text };
    for (const l of AMBIENT_LANGS) if (own[l]?.trim()) text[l] = own[l]!.trim();
    return { ...m, text };
  });
  const custom = (texts?.custom || []).filter((m) => AMBIENT_LANGS.some((l) => m.text?.[l]?.trim())).map((m) => ({ ...m, custom: true }));
  return [...builtIn, ...custom];
}

/** Elige un aviso al azar entre los ámbitos dados, evitando repetir el último. `rand` es inyectable para tests. */
export function pickAmbient(
  scopes: AmbientScope[],
  lastId?: string | null,
  rand: () => number = Math.random,
  messages: Msg[] = AMBIENT_MESSAGES,
): Msg | null {
  const pool = messages.filter((m) => scopes.includes(m.scope));
  if (pool.length === 0) return null;
  const options = pool.length > 1 ? pool.filter((m) => m.id !== lastId) : pool;
  return options[Math.min(options.length - 1, Math.floor(rand() * options.length))];
}

/** Texto del aviso en un idioma; "" si un aviso propio no lo tiene escrito en ese idioma (no se dice). */
export const ambientText = (msg: Msg, lang: string): string => (msg.text[toLang(lang)] || "").trim();

/** Espera hasta el próximo aviso: el intervalo configurado ±30 % para que no suene como un reloj. */
export function nextAmbientDelayMs(minutes: number, rand: () => number = Math.random): number {
  const base = normalizeMinutes(minutes) * 60_000;
  return Math.round(base * (0.7 + rand() * 0.6));
}
