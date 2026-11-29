/**
 * Pantalla de carga del display, con la estética del propio panel: un tren
 * recorre un diagrama de línea parando en cada estación (que se ilumina al
 * llegar) y "CARGANDO" aparece letra a letra en fichas de panel de paletas.
 * Sin movimiento si el sistema pide reducirlo.
 */
const NAVY = "#102341";
const NAVY_DEEP = "#0a1830";
const MINT = "#BFEFD5";
const TRACK = "#3d5a80";
const CYCLE_S = 6.4;
const STATIONS = 5;
const WORD = "CARGANDO";

export default function BoardLoader({ label = "Conectando con el panel" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${label}…`}
      className="rb-loader"
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "clamp(1.5rem, 5vh, 3rem)",
        background: `radial-gradient(120% 80% at 50% 40%, ${NAVY} 0%, ${NAVY_DEEP} 100%)`,
        color: MINT,
        fontFamily: "'Inter', system-ui, sans-serif",
        padding: "1rem",
        boxSizing: "border-box",
      }}
    >
      <style>{`
        .rb-loader-line { position: relative; width: min(560px, 86vw); height: 56px; }
        .rb-loader-track { position: absolute; left: 0; right: 0; top: 50%; height: 4px; transform: translateY(-50%); background: ${TRACK}; border-radius: 2px; }
        .rb-loader-station {
          position: absolute; top: 50%; width: 14px; height: 14px; margin: -7px 0 0 -7px;
          border-radius: 50%; background: ${NAVY_DEEP}; border: 3px solid ${TRACK}; box-sizing: border-box;
          animation: rb-station ${CYCLE_S}s infinite;
        }
        @keyframes rb-station {
          0%, 4% { border-color: ${TRACK}; background: ${NAVY_DEEP}; box-shadow: none; }
          8% { border-color: ${MINT}; background: ${MINT}; box-shadow: 0 0 0 6px rgba(191, 239, 213, 0.18); }
          85% { border-color: ${MINT}; background: ${MINT}; box-shadow: none; }
          95%, 100% { border-color: ${TRACK}; background: ${NAVY_DEEP}; }
        }
        .rb-loader-train {
          position: absolute; top: 50%; left: 0; width: 64px; height: 22px; margin: -11px 0 0 -32px;
          animation: rb-train ${CYCLE_S}s cubic-bezier(.45,0,.25,1) infinite;
        }
        /* Avanza de estación en estación con una parada breve en cada una */
        @keyframes rb-train {
          0%   { left: 0%;   opacity: 0; }
          4%   { left: 0%;   opacity: 1; }
          16%  { left: 25%; } 22% { left: 25%; }
          34%  { left: 50%; } 40% { left: 50%; }
          52%  { left: 75%; } 58% { left: 75%; }
          70%  { left: 100%; } 85% { left: 100%; opacity: 1; }
          95%, 100% { left: 100%; opacity: 0; }
        }
        .rb-loader-flaps { display: flex; gap: clamp(4px, 0.8vw, 8px); perspective: 600px; }
        .rb-loader-flap {
          position: relative; width: clamp(28px, 6vw, 52px); height: clamp(40px, 8.4vw, 72px);
          display: flex; align-items: center; justify-content: center;
          background: ${NAVY_DEEP}; border-radius: 6px; box-shadow: inset 0 -2px 0 rgba(0,0,0,.35), 0 0 0 1px rgba(61,90,128,.6);
          font-weight: 800; font-size: clamp(22px, 5vw, 44px); letter-spacing: 0; color: ${MINT};
          transform-origin: 50% 50%; backface-visibility: hidden;
          animation: rb-flap 3.2s ease-in-out infinite;
        }
        .rb-loader-flap::after {
          content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: rgba(0,0,0,.45);
        }
        @keyframes rb-flap {
          0%, 6%   { transform: rotateX(-90deg); opacity: 0; }
          14%, 80% { transform: rotateX(0deg);   opacity: 1; }
          90%, 100% { transform: rotateX(90deg); opacity: 0; }
        }
        .rb-loader-caption { font-size: clamp(12px, 1.8vw, 15px); letter-spacing: .18em; text-transform: uppercase; color: rgba(191,239,213,.65); }
        .rb-loader-dots::after { content: ""; animation: rb-dots 1.6s steps(4, end) infinite; }
        @keyframes rb-dots { 0% { content: ""; } 25% { content: "."; } 50% { content: ".."; } 75%, 100% { content: "..."; } }
        @media (prefers-reduced-motion: reduce) {
          .rb-loader * { animation: none !important; }
          .rb-loader-flap { transform: none; opacity: 1; }
          .rb-loader-train { left: 50%; }
          .rb-loader-station { border-color: ${MINT}; }
        }
      `}</style>

      <div className="rb-loader-flaps" aria-hidden="true">
        {WORD.split("").map((ch, i) => (
          <span key={i} className="rb-loader-flap" style={{ animationDelay: `${i * 0.09}s` }}>
            {ch}
          </span>
        ))}
      </div>

      <div className="rb-loader-line" aria-hidden="true">
        <div className="rb-loader-track" />
        {Array.from({ length: STATIONS }, (_, i) => {
          const pos = (i / (STATIONS - 1)) * 100;
          // Se ilumina cuando llega el tren (mismo ciclo que su recorrido)
          const arrive = [0.04, 0.16, 0.34, 0.52, 0.7][i] * CYCLE_S;
          return <span key={i} className="rb-loader-station" style={{ left: `${pos}%`, animationDelay: `${arrive - 0.04 * CYCLE_S}s` }} />;
        })}
        <svg className="rb-loader-train" viewBox="0 0 64 22">
          {/* Tren de alta velocidad estilizado: morro redondeado, ventanas y faro */}
          <path d="M4 4h40c9 0 16 3.5 18 11v3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill={MINT} />
          <rect x="8" y="8" width="7" height="4" rx="1" fill={NAVY} />
          <rect x="18" y="8" width="7" height="4" rx="1" fill={NAVY} />
          <rect x="28" y="8" width="7" height="4" rx="1" fill={NAVY} />
          <path d="M40 8h5c4 0 7 1.5 8.5 4H40z" fill={NAVY} />
          <circle cx="58" cy="15.5" r="1.4" fill="#FFE9A8" />
          <rect x="2" y="18" width="60" height="1.5" fill={TRACK} />
        </svg>
      </div>

      <p className="rb-loader-caption">
        <span className="rb-loader-dots">{label}</span>
      </p>
    </div>
  );
}
