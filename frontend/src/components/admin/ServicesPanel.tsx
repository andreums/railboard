import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, XCircle } from "lucide-react";
import { api, connectWS, type Service, type ServiceStop } from "../../lib/api";
import { confirmDialog } from "./dialogs";

interface EditingService {
    id?: number;
    number: string;
    operator_id: number | null;
    train_type_id: number | null;
    origin_place_id: number | null;
    destination_place_id: number | null;
    notes?: string;
}

interface EditingStop {
    id?: number;
    station_id: number;
    stop_number: number;
    stop_type: "Origin" | "Stop" | "Pass" | "Destination";
    arrival_scheduled?: string;
    departure_scheduled?: string;
    platform?: string;
    sector?: string;
}

const SERVICE_STATUS: Record<string, string> = {
    Scheduled: "Programado",
    Running: "En circulación",
    Active: "En circulación",
    Delayed: "Retrasado",
    Cancelled: "Cancelado",
    Completed: "Finalizado",
};

export default function ServicesPanel() {
    const [services, setServices] = useState<Service[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedService, setSelectedService] = useState<Service | null>(null);
    const [stops, setStops] = useState<ServiceStop[]>([]);
    const [editingService, setEditingService] = useState<EditingService | null>(null);
    const [newStop, setNewStop] = useState<EditingStop>({
        station_id: 1,
        stop_number: 1,
        stop_type: "Stop",
    });
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        refreshServices();
        const ws = connectWS(refreshServices);
        const unsubscribe = ws?.on?.("service_updated", refreshServices);
        return () => {
            if (typeof unsubscribe === "function") unsubscribe();
            if (ws && typeof ws.close === "function") ws.close();
        };
    }, []);

    useEffect(() => {
        if (selectedService) {
            loadStops(selectedService.id);
        }
    }, [selectedService]);

    const refreshServices = async () => {
        try {
            setLoading(true);
            const data = await api.listServices();
            setServices(data || []);
            setError(null);
        } catch (err) {
            setError(String(err));
        } finally {
            setLoading(false);
        }
    };

    const loadStops = async (serviceId: number) => {
        try {
            const data = await api.getServiceStops(serviceId);
            setStops(data || []);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleCreateService = async () => {
        if (!editingService?.number) return;
        try {
            await api.createService(editingService);
            setEditingService(null);
            await refreshServices();
        } catch (err) {
            setError(String(err));
        }
    };

    const handleUpdateService = async () => {
        if (!editingService?.id) return;
        try {
            await api.updateService(editingService.id, editingService);
            setEditingService(null);
            await refreshServices();
            setSelectedService(null);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleDeleteService = async (id: number) => {
        if (!(await confirmDialog({ title: "¿Eliminar este servicio?", message: "Se eliminarán también sus paradas.", danger: true }))) return;
        try {
            await api.deleteService(id);
            await refreshServices();
            setSelectedService(null);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleCancelService = async (id: number) => {
        if (!(await confirmDialog({ title: "¿Cancelar este servicio?", message: "Aparecerá como cancelado en los paneles.", confirmLabel: "Cancelar servicio", cancelLabel: "Volver", danger: true }))) return;
        try {
            await api.cancelService(id, "Cancelado desde el panel");
            await refreshServices();
            setSelectedService(null);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleAddStop = async () => {
        if (!selectedService || !newStop.station_id) return;
        try {
            await api.createServiceStop(selectedService.id, {
                ...newStop,
                stop_number: stops.length + 1,
            });
            setNewStop({
                station_id: 1,
                stop_number: stops.length + 2,
                stop_type: "Stop",
            });
            await loadStops(selectedService.id);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleDeleteStop = async (stopId: number) => {
        if (!selectedService || !(await confirmDialog({ title: "¿Eliminar esta parada?", danger: true }))) return;
        try {
            await api.deleteServiceStop(selectedService.id, stopId);
            await loadStops(selectedService.id);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleMarkArrival = async (stopId: number) => {
        try {
            const now = new Date().toISOString().split("T")[0];
            const time = new Date().toTimeString().split(" ")[0];
            await api.markArrival(stopId, `${now}T${time}Z`, "");
            if (selectedService) await loadStops(selectedService.id);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleMarkDeparture = async (stopId: number) => {
        try {
            const now = new Date().toISOString().split("T")[0];
            const time = new Date().toTimeString().split(" ")[0];
            await api.markDeparture(stopId, `${now}T${time}Z`);
            if (selectedService) await loadStops(selectedService.id);
        } catch (err) {
            setError(String(err));
        }
    };

    if (loading) return <div className="p-6 text-center text-slate-500">Cargando servicios...</div>;

    return (
        <div className="space-y-6">
            {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    Error: {error}
                </div>
            )}

            <div className="flex gap-2">
                <button
                    onClick={() => setEditingService({ number: "", operator_id: null, train_type_id: null, origin_place_id: null, destination_place_id: null })}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                >
                    <Plus size={16} aria-hidden="true" /> Nuevo servicio
                </button>
                {selectedService && (
                    <button
                        onClick={() => handleDeleteService(selectedService.id)}
                        className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100"
                    >
                        <Trash2 size={16} aria-hidden="true" /> Eliminar
                    </button>
                )}
            </div>

            {/* Create/Edit Service Modal */}
            {editingService && (
                <div className="rounded-xl border border-blue-200 bg-white p-6 shadow-sm">
                    <h3 className="text-lg font-bold text-slate-900 mb-4">
                        {editingService.id ? "Editar Servicio" : "Nuevo Servicio"}
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                        <input
                            type="text"
                            placeholder="Número de servicio (ej: AVE-001)"
                            value={editingService.number}
                            onChange={(e) =>
                                setEditingService({ ...editingService, number: e.target.value })
                            }
                            className="col-span-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                        />
                        <input
                            type="number"
                            placeholder="ID de operador"
                            value={editingService.operator_id || ""}
                            onChange={(e) =>
                                setEditingService({
                                    ...editingService,
                                    operator_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                        />
                        <input
                            type="number"
                            placeholder="ID de tipo de tren"
                            value={editingService.train_type_id || ""}
                            onChange={(e) =>
                                setEditingService({
                                    ...editingService,
                                    train_type_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                        />
                        <input
                            type="number"
                            placeholder="ID de lugar origen"
                            value={editingService.origin_place_id || ""}
                            onChange={(e) =>
                                setEditingService({
                                    ...editingService,
                                    origin_place_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                        />
                        <input
                            type="number"
                            placeholder="ID de lugar destino"
                            value={editingService.destination_place_id || ""}
                            onChange={(e) =>
                                setEditingService({
                                    ...editingService,
                                    destination_place_id: e.target.value ? Number(e.target.value) : null,
                                })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                        />
                        <textarea
                            placeholder="Notas"
                            value={editingService.notes || ""}
                            onChange={(e) =>
                                setEditingService({ ...editingService, notes: e.target.value })
                            }
                            className="col-span-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                            rows={2}
                        />
                    </div>
                    <div className="flex gap-2 mt-4">
                        <button
                            onClick={
                                editingService.id
                                    ? handleUpdateService
                                    : handleCreateService
                            }
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                        >
                            {editingService.id ? "Actualizar" : "Crear"}
                        </button>
                        <button
                            onClick={() => setEditingService(null)}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                        >
                            Cancelar
                        </button>
                    </div>
                </div>
            )}

            {/* Services List */}
            <div className="grid grid-cols-1 gap-4">
                {services.map((service) => (
                    <div
                        key={service.id}
                        className={`p-4 border rounded-lg cursor-pointer transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-900 ${selectedService?.id === service.id
                            ? "border-blue-200 bg-blue-50"
                            : "border-slate-200 bg-white hover:border-slate-300"
                            }`}
                        onClick={() => setSelectedService(service)}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selectedService?.id === service.id}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedService(service); } }}
                    >
                        <div className="flex justify-between items-start">
                            <div className="flex-1">
                                <div className="font-bold text-lg text-slate-900">{service.number}</div>
                                <div className="text-sm text-slate-600">
                                    {service.origin_name} → {service.destination_name}
                                </div>
                                <div className="text-sm text-slate-700">
                                    {service.operator_name} / {service.train_type_name || "—"}
                                </div>
                                <div className="text-xs text-slate-500 mt-1">
                                    Estado: {SERVICE_STATUS[service.status] ?? service.status}
                                    {service.delay_minutes ? ` (+${service.delay_minutes}m)` : ""}
                                </div>
                            </div>
                            <span
                                className={`px-3 py-1 rounded-full text-xs font-semibold ${service.status === "Cancelled"
                                    ? "bg-red-100 text-red-800"
                                    : service.status === "Completed"
                                        ? "bg-slate-100 text-slate-600"
                                        : "bg-blue-50 text-blue-900"
                                    }`}
                            >
                                {SERVICE_STATUS[service.status] ?? service.status}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

            {/* Stops List */}
            {selectedService && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h3 className="text-lg font-bold text-slate-900 mb-4">Paradas ({stops.length})</h3>

                    <div className="space-y-2 mb-6">
                        {stops.map((stop) => (
                            <div
                                key={stop.id}
                                className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex justify-between items-center"
                            >
                                <div className="flex-1">
                                    <div className="font-bold text-slate-900">{stop.stop_number}. {stop.station_name}</div>
                                    <div className="text-sm text-slate-600">
                                        Llegada: {stop.arrival_scheduled}
                                        {stop.arrival_actual && ` (${stop.arrival_actual})`}
                                        {stop.delay_minutes ? ` +${stop.delay_minutes}m` : ""}
                                    </div>
                                    {stop.departure_scheduled && (
                                        <div className="text-sm text-slate-600">
                                            Salida: {stop.departure_scheduled}
                                            {stop.departure_actual && ` (${stop.departure_actual})`}
                                        </div>
                                    )}
                                    <div className="text-xs text-slate-500 mt-1">
                                        {stop.platform && `Andén ${stop.platform}${stop.sector ? `/${stop.sector}` : ""}`}
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    {stop.state === "Scheduled" && (
                                        <>
                                            <button
                                                onClick={() => handleMarkArrival(stop.id)}
                                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                            >
                                                Llegar
                                            </button>
                                            {stop.stop_type !== "Origin" && (
                                                <button
                                                    onClick={() => handleMarkDeparture(stop.id)}
                                                    className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                                >
                                                    Salir
                                                </button>
                                            )}
                                        </>
                                    )}
                                    <button
                                        onClick={() => handleDeleteStop(stop.id)}
                                        className="inline-flex items-center justify-center rounded-md border border-red-200 bg-red-50 px-3 py-1 text-sm font-medium text-red-700 hover:bg-red-100"
                                    >
                                        Borrar
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Add Stop Form */}
                    <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                        <h4 className="font-bold text-slate-900 mb-3">Agregar Parada</h4>
                        <div className="grid grid-cols-3 gap-3">
                            <input
                                type="number"
                                placeholder="ID Estación"
                                value={newStop.station_id}
                                onChange={(e) =>
                                    setNewStop({ ...newStop, station_id: Number(e.target.value) })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                            />
                            <select
                                value={newStop.stop_type}
                                onChange={(e) =>
                                    setNewStop({
                                        ...newStop,
                                        stop_type: e.target.value as EditingStop["stop_type"],
                                    })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                            >
                                <option value="Origin">Origen</option>
                                <option value="Stop">Parada</option>
                                <option value="Pass">Paso</option>
                                <option value="Destination">Destino</option>
                            </select>
                            <input
                                type="time"
                                placeholder="Llegada"
                                value={newStop.arrival_scheduled || ""}
                                onChange={(e) =>
                                    setNewStop({
                                        ...newStop,
                                        arrival_scheduled: e.target.value,
                                    })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                            />
                            <input
                                type="time"
                                placeholder="Salida"
                                value={newStop.departure_scheduled || ""}
                                onChange={(e) =>
                                    setNewStop({
                                        ...newStop,
                                        departure_scheduled: e.target.value,
                                    })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                            />
                            <input
                                type="text"
                                placeholder="Andén"
                                value={newStop.platform || ""}
                                onChange={(e) =>
                                    setNewStop({ ...newStop, platform: e.target.value })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                            />
                            <input
                                type="text"
                                placeholder="Sector"
                                value={newStop.sector || ""}
                                onChange={(e) =>
                                    setNewStop({ ...newStop, sector: e.target.value })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none"
                            />
                        </div>
                        <button
                            onClick={handleAddStop}
                            className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                        >
                            <Plus size={16} aria-hidden="true" /> Añadir parada
                        </button>
                    </div>

                    {/* Service Actions */}
                    <div className="flex gap-2 mt-6">
                        <button
                            onClick={() => {
                                setEditingService({
                                    id: selectedService.id,
                                    number: selectedService.number,
                                    operator_id: selectedService.operator_id,
                                    train_type_id: selectedService.train_type_id,
                                    origin_place_id: selectedService.origin_place_id,
                                    destination_place_id: selectedService.destination_place_id,
                                    notes: selectedService.notes ?? undefined,
                                });
                            }}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                        >
                            <Pencil size={16} aria-hidden="true" /> Editar
                        </button>
                        {selectedService.status !== "Cancelled" && (
                            <button
                                onClick={() => handleCancelService(selectedService.id)}
                                className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-red-100"
                            >
                                <XCircle size={16} aria-hidden="true" /> Cancelar servicio
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
