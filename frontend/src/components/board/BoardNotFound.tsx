/** La dirección no corresponde a ninguna pantalla. Se sigue consultando: si se crea, aparece sola. */
export default function BoardNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-white" style={{ background: "#050a14" }}>
      <h1 className="text-2xl font-bold">Esta pantalla no existe</h1>
      <p className="max-w-sm text-slate-300">Comprueba la dirección o ábrela desde el panel de administración.</p>
      <a href="/admin/displays" className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-900">Ir a mis pantallas</a>
    </main>
  );
}
