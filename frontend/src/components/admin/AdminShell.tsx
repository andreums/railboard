import { useEffect, useState, type ReactNode } from "react";
import { DialogHost } from "./dialogs";
import OrgSwitcher, { useActiveOrgRole } from "./OrgSwitcher";
import {
  LayoutDashboard, ShieldCheck, FileJson, Route as RouteIcon, Building2, Train as TrainIcon, Tags, MapPin,
  ClipboardList, Monitor, Building, Palette, Mic, Volume2, Menu, X, Sun, Moon, Map as MapIcon, Users, type LucideIcon, AudioLines } from "lucide-react";

/**
 * Armazón común del panel de administración: barra lateral, navegación móvil,
 * barra superior y tema claro/oscuro. Lo usan /admin y las páginas de detalle
 * (p. ej. /admin/displays/:id) para que todo el panel se vea igual.
 */

export type AdminSection =
  | "dashboard" | "station" | "displays" | "trains" | "routes" | "operators" | "types" | "styles"
  | "places" | "services" | "locutions" | "voice" | "voicestudio" | "validation" | "import" | "map" | "users" | "organizations" | "members";

export const ADMIN_SECTIONS: AdminSection[] = [
  "dashboard", "station", "displays", "trains", "routes", "operators", "types", "styles",
  "places", "services", "locutions", "voice", "voicestudio", "validation", "import", "map", "users", "organizations", "members",
];

export const ADMIN_NAV: { label: string; items: { id: AdminSection; label: string; icon: LucideIcon }[] }[] = [
  {
    label: "General",
    items: [
      { id: "dashboard", label: "Panel", icon: LayoutDashboard },
      { id: "validation", label: "Validación", icon: ShieldCheck },
      { id: "import", label: "Importación de datos", icon: FileJson },
      { id: "users", label: "Usuarios", icon: Users },
      { id: "organizations", label: "Organizaciones", icon: Building2 },
      { id: "members", label: "Miembros", icon: Users },
    ],
  },
  {
    label: "Infraestructura ferroviaria",
    items: [
      { id: "routes", label: "Rutas", icon: RouteIcon },
      { id: "map", label: "Mapa de rutas", icon: MapIcon },
      { id: "operators", label: "Operadores", icon: Building2 },
      { id: "trains", label: "Trenes", icon: TrainIcon },
      { id: "types", label: "Tipos de tren", icon: Tags },
      { id: "places", label: "Destinos", icon: MapPin },
      { id: "services", label: "Servicios", icon: ClipboardList },
    ],
  },
  {
    label: "Displays y señalética",
    items: [
      { id: "displays", label: "Displays", icon: Monitor },
      { id: "station", label: "Estación actual", icon: Building },
      { id: "styles", label: "Estilos", icon: Palette },
    ],
  },
  {
    label: "Audio y locuciones",
    items: [
      { id: "voice", label: "Voz e idiomas", icon: Mic },
      { id: "voicestudio", label: "Voice Studio", icon: AudioLines },
      { id: "locutions", label: "Locuciones", icon: Volume2 },
    ],
  },
];

export const adminSectionLabel = (id: AdminSection): string =>
  ADMIN_NAV.flatMap((g) => g.items).find((item) => item.id === id)?.label ?? "Panel";

// ── Tema ────────────────────────────────────────────────────────────────────
const THEME_KEY = "rb-admin-theme";

function initialAdminDark(): boolean {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch {
    // almacenamiento no disponible (modo privado, etc.)
  }
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;
}

/** Tema del panel: preferencia guardada o, si no hay, la del sistema. */
export function useAdminTheme() {
  const [dark, setDark] = useState<boolean>(initialAdminDark);
  const toggle = () =>
    setDark((prev) => {
      const next = !prev;
      try { window.localStorage.setItem(THEME_KEY, next ? "dark" : "light"); } catch { /* sin almacenamiento */ }
      return next;
    });
  return { dark, toggle };
}

/** Clase raíz del panel (aplica el tema). Útil también para pantallas de carga. */
export const adminRootClass = (dark: boolean) => `admin-root${dark ? " dark" : ""}`;

// ── Armazón ─────────────────────────────────────────────────────────────────
export default function AdminShell({
  active,
  onNavigate,
  title,
  subtitle,
  actions,
  dark,
  onToggleTheme,
  children,
}: {
  /** Sección marcada en la barra lateral. */
  active: AdminSection | null;
  /** Navegación dentro de /admin; si se omite, los enlaces van a /admin#seccion. */
  onNavigate?: (id: AdminSection) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Botones a la derecha de la barra superior (antes del conmutador de tema). */
  actions?: ReactNode;
  dark: boolean;
  onToggleTheme: () => void;
  children: ReactNode;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const readOnly = useActiveOrgRole() === "viewer";

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileNavOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileNavOpen]);

  const go = (id: AdminSection) => {
    setMobileNavOpen(false);
    if (onNavigate) onNavigate(id);
    else window.location.assign(`/admin#${id}`);
  };

  const brand = (
    <a href="/admin" className="flex items-center gap-3">
      <div className="w-8 h-8 bg-blue-900 rounded-lg flex items-center justify-center font-bold text-white text-sm">
        RB
      </div>
      <div>
        <div className="text-base font-bold text-slate-900">RailBoard</div>
        <p className="text-xs text-slate-500">Administración</p>
      </div>
    </a>
  );

  const navList = (
    <nav aria-label="Secciones" className="space-y-6">
      {ADMIN_NAV.map((group) => (
        <div key={group.label}>
          <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-400">
            {group.label}
          </div>
          <div className="space-y-0.5">
            {group.items.map((tab) => {
              const Icon = tab.icon;
              const isActive = active === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => go(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "bg-blue-50 text-blue-900 font-semibold"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon size={17} className="shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className={`${adminRootClass(dark)} min-h-screen bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[260px_1fr]`}>
      {/* Barra lateral (escritorio) */}
      <aside className="hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-slate-200 bg-white">
        <div className="px-5 py-5 border-b border-slate-200">{brand}</div>
        <div className="flex-1 px-3 py-4 overflow-y-auto">{navList}</div>
      </aside>

      {/* Navegación móvil: panel deslizante */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navegación">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileNavOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl animate-drawerIn">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              {brand}
              <button
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Cerrar menú"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 px-3 py-4 overflow-y-auto">{navList}</div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex items-center justify-between gap-3 px-4 md:px-6 lg:px-8 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => setMobileNavOpen(true)}
                className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
                aria-label="Abrir menú"
                aria-expanded={mobileNavOpen}
              >
                <Menu size={20} aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold text-slate-900">{title}</h1>
                {subtitle && <p className="truncate text-sm text-slate-500">{subtitle}</p>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <OrgSwitcher />
              <button
                onClick={onToggleTheme}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 shadow-sm hover:bg-slate-50"
                aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
                aria-pressed={dark}
                title={dark ? "Modo claro" : "Modo oscuro"}
              >
                {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
              </button>
              {actions}
            </div>
          </div>
        </header>
        {readOnly && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 md:px-6 lg:px-8">
            Solo lectura en esta organización: no puedes guardar cambios.
          </div>
        )}
        {/* Con acceso de solo lectura el contenido queda inerte: ningún control es utilizable. */}
        <div {...(readOnly ? { inert: "" } : {})} aria-disabled={readOnly || undefined}>
          {children}
        </div>
      </div>
      <DialogHost />
    </div>
  );
}
