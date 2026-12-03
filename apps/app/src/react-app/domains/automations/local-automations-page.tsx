/** @jsxImportSource react */
import { useMemo, useState, useSyncExternalStore } from "react";
import { CalendarClock, Clock3, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import type { AutomationSchedule } from "@openwork/types/automations";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import {
  createLocalAutomation,
  deleteLocalAutomation,
  formatLocalAutomationSchedule,
  formatLocalAutomationTime,
  localAutomationsSnapshot,
  recordLocalAutomationRun,
  subscribeLocalAutomations,
  updateLocalAutomation,
  type LocalAutomation,
} from "./local-automations";

const WEEKDAYS = [
  { value: 1, label: "Lun" },
  { value: 2, label: "Mar" },
  { value: 3, label: "Mié" },
  { value: 4, label: "Jue" },
  { value: 5, label: "Vie" },
  { value: 6, label: "Sáb" },
  { value: 0, label: "Dom" },
] as const;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

type Draft = {
  name: string;
  instructions: string;
  schedule: AutomationSchedule;
  enabled: boolean;
};

function localTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Bogota";
}

function scheduleTimezone(schedule: AutomationSchedule) {
  return schedule.kind === "event" ? localTimezone() : schedule.timezone || localTimezone();
}

function defaultSchedule(): AutomationSchedule {
  return { kind: "daily", timezone: localTimezone(), hour: 9, minute: 0 };
}

function emptyDraft(): Draft {
  return { name: "", instructions: "", schedule: defaultSchedule(), enabled: true };
}

function draftFrom(automation: LocalAutomation): Draft {
  return {
    name: automation.name,
    instructions: automation.instructions,
    schedule: automation.schedule,
    enabled: automation.enabled,
  };
}

function timeValue(hour: number, minute = 0) {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function parseTime(value: string, fallbackHour: number) {
  const [hour, minute] = value.split(":").map(Number);
  return Number.isInteger(hour) && Number.isInteger(minute)
    ? { hour, minute }
    : { hour: fallbackHour, minute: 0 };
}

function toLocalDateTime(value: number) {
  const date = new Date(value);
  const part = (number: number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}T${part(date.getHours())}:${part(date.getMinutes())}`;
}

function ScheduleEditor({
  schedule,
  onChange,
}: {
  schedule: AutomationSchedule;
  onChange: (schedule: AutomationSchedule) => void;
}) {
  const kind = schedule.kind === "calendar" || schedule.kind === "event" ? "daily" : schedule.kind;
  const time = schedule.kind === "daily" || schedule.kind === "weekly"
    ? { hour: schedule.hour, minute: schedule.minute }
    : { hour: 9, minute: 0 };
  const days = schedule.kind === "weekly" || schedule.kind === "interval" ? schedule.daysOfWeek : [1, 2, 3, 4, 5];
  const everyHours = schedule.kind === "interval" ? schedule.everyHours : 3;
  const startHour = schedule.kind === "interval" ? schedule.startHour : 9;
  const endHour = schedule.kind === "interval" ? schedule.endHour : 18;

  const changeKind = (next: "once" | "daily" | "weekly" | "interval") => {
    const timezone = schedule.kind === "event" ? localTimezone() : schedule.timezone || localTimezone();
    if (next === "once") return onChange({ kind: "once", timezone, at: Date.now() + 24 * 60 * 60_000 });
    if (next === "daily") return onChange({ kind: "daily", timezone, hour: time.hour, minute: time.minute });
    if (next === "weekly") return onChange({ kind: "weekly", timezone, daysOfWeek: days.length ? days : [1, 2, 3, 4, 5], hour: time.hour, minute: time.minute });
    onChange({ kind: "interval", timezone, everyHours, daysOfWeek: days, startHour, endHour });
  };

  const toggleDay = (day: number) => {
    if (schedule.kind !== "weekly" && schedule.kind !== "interval") return;
    const selected = schedule.daysOfWeek.includes(day);
    const next = selected ? schedule.daysOfWeek.filter((value) => value !== day) : [...schedule.daysOfWeek, day].sort((left, right) => left - right);
    if (!next.length) return;
    onChange({ ...schedule, daysOfWeek: next });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Frecuencia</Label>
        <div className="flex flex-wrap gap-2">
          {([
            ["daily", "Diario"],
            ["weekly", "Semanal"],
            ["interval", "Cada pocas horas"],
            ["once", "Una vez"],
          ] as const).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={kind === value ? "secondary" : "outline"}
              onClick={() => changeKind(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {kind === "once" ? (
        <div className="space-y-2">
          <Label htmlFor="local-automation-once">Fecha y hora</Label>
          <Input
            id="local-automation-once"
            type="datetime-local"
            value={schedule.kind === "once" ? toLocalDateTime(schedule.at) : toLocalDateTime(Date.now() + 24 * 60 * 60_000)}
            onChange={(event) => {
              const at = new Date(event.currentTarget.value).getTime();
              if (Number.isFinite(at)) onChange({ kind: "once", timezone: scheduleTimezone(schedule), at });
            }}
          />
        </div>
      ) : kind === "interval" ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="local-automation-every">Cada</Label>
            <select
              id="local-automation-every"
              className="h-9 w-full rounded-lg border border-border bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              value={schedule.kind === "interval" ? schedule.everyHours : 3}
              onChange={(event) => {
                const value = Number(event.currentTarget.value);
                if (schedule.kind === "interval") onChange({ ...schedule, everyHours: value });
                else onChange({ kind: "interval", timezone: scheduleTimezone(schedule), everyHours: value, daysOfWeek: days, startHour, endHour });
              }}
            >
              {[1, 2, 3, 4, 6, 8, 12].map((hours) => (
                <option key={hours} value={hours}>{hours === 1 ? "1 hora" : `${hours} horas`}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="local-automation-from">Desde</Label>
            <select
              id="local-automation-from"
              className="h-9 w-full rounded-lg border border-border bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              value={startHour}
              onChange={(event) => {
                const value = Number(event.currentTarget.value);
                if (schedule.kind === "interval") onChange({ ...schedule, startHour: value, endHour: Math.max(schedule.endHour, value + 1) });
              }}
            >
              {HOURS.map((hour) => <option key={hour} value={hour}>{timeValue(hour)}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="local-automation-until">Hasta</Label>
            <select
              id="local-automation-until"
              className="h-9 w-full rounded-lg border border-border bg-input/50 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              value={endHour}
              onChange={(event) => {
                const value = Number(event.currentTarget.value);
                if (schedule.kind === "interval" && value > schedule.startHour) onChange({ ...schedule, endHour: value });
              }}
            >
              {HOURS.slice(startHour + 1).concat(24).map((hour) => (
                <option key={hour} value={hour}>{hour === 24 ? "Fin del día" : timeValue(hour)}</option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="local-automation-time">Hora</Label>
          <Input
            id="local-automation-time"
            type="time"
            value={timeValue(time.hour, time.minute)}
            onChange={(event) => {
              const parsed = parseTime(event.currentTarget.value, time.hour);
              if (schedule.kind === "daily") onChange({ ...schedule, ...parsed });
              else if (schedule.kind === "weekly") onChange({ ...schedule, ...parsed });
            }}
          />
        </div>
      )}

      {(kind === "weekly" || kind === "interval") ? (
        <div className="space-y-2">
          <Label>Días</Label>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => (
              <Button
                key={day.value}
                type="button"
                size="sm"
                variant={(schedule.kind === "weekly" || schedule.kind === "interval") && schedule.daysOfWeek.includes(day.value) ? "secondary" : "outline"}
                onClick={() => toggleDay(day.value)}
              >
                {day.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Zona horaria: {scheduleTimezone(schedule)}. Las ejecuciones usan el modelo y las conexiones configuradas en este equipo.
      </p>
    </div>
  );
}

function statusLabel(automation: LocalAutomation) {
  const latest = automation.runs[0];
  if (!automation.enabled) return "Pausada";
  if (!latest) return "Lista";
  if (latest.status === "failed") return "Falló la última ejecución";
  return "Ejecutada";
}

export function LocalAutomationsPage({
  workspaceId,
  workspaceName,
  onRun,
}: {
  workspaceId: string | null;
  workspaceName?: string;
  onRun?: (automation: LocalAutomation) => Promise<void>;
}) {
  const automations = useSyncExternalStore(
    subscribeLocalAutomations,
    localAutomationsSnapshot,
    localAutomationsSnapshot,
  );
  const [editing, setEditing] = useState<LocalAutomation | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LocalAutomation | null>(null);

  const sorted = useMemo(() => [...automations].sort((left, right) => {
    if (left.enabled !== right.enabled) return left.enabled ? -1 : 1;
    return (left.nextRunAt ?? Number.MAX_SAFE_INTEGER) - (right.nextRunAt ?? Number.MAX_SAFE_INTEGER);
  }), [automations]);

  const openCreate = () => {
    setDraft(emptyDraft());
    setEditing("new");
  };

  const openEdit = (automation: LocalAutomation) => {
    setDraft(draftFrom(automation));
    setEditing(automation);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditing(null);
  };

  const save = () => {
    const name = draft.name.trim();
    const instructions = draft.instructions.trim();
    if (!name || !instructions) return;
    if (!workspaceId) {
      toast.error("No hay un espacio de trabajo activo. Abre uno antes de crear la automatización.");
      return;
    }
    setSaving(true);
    try {
      if (editing === "new") {
        createLocalAutomation({ name, instructions, schedule: draft.schedule, workspaceId });
        toast.success("Automatización creada. Se ejecutará mientras Visso esté abierto.");
      } else if (editing) {
        updateLocalAutomation(editing.id, {
          name,
          instructions,
          schedule: draft.schedule,
          enabled: draft.enabled,
        });
        toast.success("Automatización actualizada.");
      }
      setEditing(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la automatización.");
    } finally {
      setSaving(false);
    }
  };

  const runNow = async (automation: LocalAutomation) => {
    if (!onRun || runningId) return;
    setRunningId(automation.id);
    try {
      await onRun(automation);
      recordLocalAutomationRun(automation.id, { status: "started" });
      toast.success(`“${automation.name}” se abrió en una nueva sesión.`);
    } catch (error) {
      recordLocalAutomationRun(automation.id, {
        status: "failed",
        error: error instanceof Error ? error.message : "No se pudo iniciar la tarea.",
      });
      toast.error(error instanceof Error ? error.message : "No se pudo iniciar la tarea.");
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-6" data-visso-local-automations>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Automatizaciones</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Tareas que se ejecutan en este equipo mientras Visso esté abierto.
            {workspaceName ? ` Espacio de trabajo: ${workspaceName}.` : ""}
          </p>
        </div>
        <Button onClick={openCreate} disabled={!workspaceId}>
          <Plus className="size-4" />
          Nueva automatización
        </Button>
      </header>

      {!workspaceId ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Abre un espacio de trabajo para crear automatizaciones locales.
        </div>
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed p-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Clock3 className="size-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-medium">Aún no hay automatizaciones</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Programa una revisión recurrente, un resumen o una tarea de seguimiento.
              Cada ejecución abre una sesión nueva en este espacio de trabajo.
            </p>
          </div>
          <Button onClick={openCreate}><Plus className="size-4" />Crear la primera</Button>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((automation) => {
            const latest = automation.runs[0];
            return (
              <article key={automation.id} className="rounded-xl border border-border bg-card p-4" data-local-automation={automation.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-medium">{automation.name}</h2>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${automation.enabled ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground"}`}>
                        {statusLabel(automation)}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarClock className="size-3.5" />
                      {formatLocalAutomationSchedule(automation.schedule)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Próxima: {formatLocalAutomationTime(automation.nextRunAt)} · Última: {formatLocalAutomationTime(automation.lastRunAt)}
                    </p>
                    {latest?.status === "failed" && latest.error ? (
                      <p role="alert" className="mt-2 text-xs text-destructive">{latest.error}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Switch
                      checked={automation.enabled}
                      onCheckedChange={(checked) => updateLocalAutomation(automation.id, { enabled: checked })}
                      aria-label={automation.enabled ? "Pausar automatización" : "Activar automatización"}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Ejecutar ${automation.name} ahora`}
                      disabled={!onRun || runningId !== null}
                      onClick={() => void runNow(automation)}
                    >
                      {runningId === automation.id ? <Pause className="size-4 animate-pulse" /> : <Play className="size-4" />}
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Editar ${automation.name}`} onClick={() => openEdit(automation)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Eliminar ${automation.name}`} onClick={() => setDeleteTarget(automation)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{automation.instructions}</p>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) closeEditor(); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nueva automatización" : "Editar automatización"}</DialogTitle>
            <DialogDescription>
              Cada ejecución abre una sesión nueva con estas instrucciones. Visso debe estar abierto a la hora programada.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div className="space-y-2">
              <Label htmlFor="local-automation-name">Nombre</Label>
              <Input
                id="local-automation-name"
                value={draft.name}
                maxLength={120}
                required
                placeholder="Seguimiento de compromisos del portafolio"
                onChange={(event) => {
                  const name = event.currentTarget.value;
                  setDraft((current) => ({ ...current, name }))
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="local-automation-instructions">Instrucciones</Label>
              <Textarea
                id="local-automation-instructions"
                className="min-h-32 resize-y"
                value={draft.instructions}
                required
                placeholder="Describe el resultado esperado, las fuentes que debe revisar y qué debe incluir la respuesta."
                onChange={(event) => {
                  const instructions = event.currentTarget.value;
                  setDraft((current) => ({ ...current, instructions }))
                }}
              />
            </div>
            <ScheduleEditor
              schedule={draft.schedule}
              onChange={(schedule) => setDraft((current) => ({ ...current, schedule }))}
            />
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={draft.enabled}
                onCheckedChange={(checked) => setDraft((current) => ({ ...current, enabled: checked }))}
                aria-label="Automatización activa"
              />
              Activa
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={closeEditor}>Cancelar</Button>
            <Button type="button" disabled={saving || !draft.name.trim() || !draft.instructions.trim()} onClick={save}>
              {saving ? "Guardando…" : editing === "new" ? "Crear automatización" : "Guardar cambios"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar “{deleteTarget?.name}”?</DialogTitle>
            <DialogDescription>
              La automatización dejará de ejecutarse. Las sesiones que ya abrió se conservan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>Cancelar</Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (deleteTarget) {
                  deleteLocalAutomation(deleteTarget.id);
                  toast.success("Automatización eliminada.");
                }
                setDeleteTarget(null);
              }}
            >
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
