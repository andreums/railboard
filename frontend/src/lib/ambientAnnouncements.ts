/**
 * Avisos generales aleatorios de estación y andén (no dependen de ningún tren).
 * La megafonía automática los reparte de vez en cuando, sin repetir el último.
 */
export type AmbientScope = "platform" | "station";
export type AmbientLang = "es" | "ca" | "en" | "fr" | "eu" | "gl";

type Msg = { id: string; scope: AmbientScope; text: Record<AmbientLang, string> };

export const AMBIENT_MESSAGES: Msg[] = [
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
      es: "Está prohibido cruzar las vías. Utilice los pasos habilitados.",
      ca: "Està prohibit creuar les vies. Utilitzi els passos habilitats.",
      en: "Crossing the tracks is forbidden. Please use the designated crossings.",
      fr: "Il est interdit de traverser les voies. Utilisez les passages prévus.",
      eu: "Debekatuta dago trenbideak zeharkatzea. Erabili baimendutako pasabideak.",
      gl: "Está prohibido cruzar as vías. Utilice os pasos habilitados.",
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
];

export const RANDOM_ANNOUNCE_DEFAULT_MINUTES = 10;
export const RANDOM_ANNOUNCE_MIN_MINUTES = 1;
export const RANDOM_ANNOUNCE_MAX_MINUTES = 120;

export const normalizeMinutes = (value: unknown): number => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return RANDOM_ANNOUNCE_DEFAULT_MINUTES;
  return Math.min(RANDOM_ANNOUNCE_MAX_MINUTES, Math.max(RANDOM_ANNOUNCE_MIN_MINUTES, n));
};

const toLang = (lang: string): AmbientLang => (lang === "va" ? "ca" : (["es", "ca", "en", "fr", "eu", "gl"].includes(lang) ? (lang as AmbientLang) : "es"));

/** Elige un aviso al azar entre los ámbitos dados, evitando repetir el último. `rand` es inyectable para tests. */
export function pickAmbient(
  scopes: AmbientScope[],
  lastId?: string | null,
  rand: () => number = Math.random,
): Msg | null {
  const pool = AMBIENT_MESSAGES.filter((m) => scopes.includes(m.scope));
  if (pool.length === 0) return null;
  const options = pool.length > 1 ? pool.filter((m) => m.id !== lastId) : pool;
  return options[Math.min(options.length - 1, Math.floor(rand() * options.length))];
}

export const ambientText = (msg: Msg, lang: string): string => msg.text[toLang(lang)];

/** Espera hasta el próximo aviso: el intervalo configurado ±30 % para que no suene como un reloj. */
export function nextAmbientDelayMs(minutes: number, rand: () => number = Math.random): number {
  const base = normalizeMinutes(minutes) * 60_000;
  return Math.round(base * (0.7 + rand() * 0.6));
}
