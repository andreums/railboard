import { Link, Navigate } from "react-router-dom";
import { Monitor, Train, Users, ShieldCheck } from "lucide-react";

/** Portada pública de RailBoard: qué es y por dónde empezar. */
export default function Landing() {
  // PWA instalada (arranca en «/»): abre directamente la última pantalla con megafonía.
  const standalone = typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches;
  const last = standalone ? localStorage.getItem("rb-last-display") : null;
  if (last && last.startsWith("/display")) return <Navigate to={last} replace />;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <span className="text-lg font-extrabold tracking-tight text-blue-900">RailBoard</span>
          <Link to="/admin" className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            Entrar al panel
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6">
        <section className="py-20 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Paneles de información ferroviaria, en tiempo real
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
            RailBoard muestra salidas, llegadas y avisos en las pantallas de tus estaciones. Se gestiona desde un panel
            web, con trenes, servicios y displays organizados por equipo.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/admin" className="rounded-lg bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800">
              Entrar al panel
            </Link>
            <a href="#como-funciona" className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Cómo funciona
            </a>
          </div>
        </section>

        <section aria-labelledby="ejemplo-horarios" className="pb-20">
          <h2 id="ejemplo-horarios" className="text-center text-2xl font-extrabold tracking-tight">Así se ve un tablero de salidas</h2>
          <p className="mt-2 text-center text-sm text-slate-500">Ejemplo ilustrativo con datos ficticios.</p>
          <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between bg-blue-900 px-5 py-3 text-white">
              <span className="font-bold">Estación Central</span>
              <span className="text-sm opacity-80">Salidas</span>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-2 font-semibold">Hora</th>
                  <th className="px-5 py-2 font-semibold">Tren</th>
                  <th className="px-5 py-2 font-semibold">Destino</th>
                  <th className="px-5 py-2 font-semibold">Andén</th>
                  <th className="px-5 py-2 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  { h: "08:15", t: "R-204", d: "Puerto Norte", a: "2", e: "En hora", c: "text-emerald-700" },
                  { h: "08:32", t: "E-118", d: "Valle Alto", a: "4", e: "Retrasado 5 min", c: "text-amber-700" },
                  { h: "08:47", t: "R-311", d: "Costa Sur", a: "1", e: "En hora", c: "text-emerald-700" },
                  { h: "09:05", t: "A-027", d: "Aeropuerto", a: "3", e: "Embarque", c: "text-blue-900" },
                  { h: "09:20", t: "R-208", d: "Puerto Norte", a: "2", e: "Cancelado", c: "text-red-700" },
                ].map((r) => (
                  <tr key={r.h + r.t}>
                    <td className="px-5 py-3 font-semibold tabular-nums">{r.h}</td>
                    <td className="px-5 py-3">{r.t}</td>
                    <td className="px-5 py-3">{r.d}</td>
                    <td className="px-5 py-3 tabular-nums">{r.a}</td>
                    <td className={`px-5 py-3 font-semibold ${r.c}`}>{r.e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="como-funciona" className="grid gap-6 pb-20 md:grid-cols-3">
          {[
            { icon: Train, title: "Trenes y servicios", text: "Da de alta trenes y servicios con sus paradas, retrasos y andenes." },
            { icon: Monitor, title: "Displays", text: "Cada estación tiene su pantalla con su propia configuración y se abre con un enlace único." },
            { icon: Users, title: "Equipos y permisos", text: "Organizaciones con roles de owner, admin, editor y viewer para controlar quién edita qué." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <Icon size={24} className="text-blue-900" aria-hidden="true" />
              <h2 className="mt-4 text-base font-bold">{title}</h2>
              <p className="mt-2 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </section>

        <section className="mb-20 flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <ShieldCheck size={24} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">Acceso restringido</h2>
            <p className="mt-2 text-sm text-slate-600">
              El panel requiere usuario y contraseña. Si no tienes acceso, pide a un administrador que te dé de alta.
              Si has olvidado tu contraseña, pide que te envíen un enlace de restablecimiento al correo.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        RailBoard
      </footer>
    </div>
  );
}
