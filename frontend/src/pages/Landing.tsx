import { Link } from "react-router-dom";
import { Monitor, Train, Users, ShieldCheck } from "lucide-react";

/** Portada pública de RailBoard: qué es y por dónde empezar. */
export default function Landing() {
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
