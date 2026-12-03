/**
 * Local Automations for the Visso desktop.
 *
 * A local Automation is a recurring prompt owned by this machine. Nothing is
 * sent to OpenWork Cloud or Den: the definition lives in localStorage and the
 * scheduler starts a normal local session when an occurrence is due. Because
 * sessions need the app (and the engine) to be running, missed occurrences are
 * coalesced into one run when Visso opens again, never replayed in a loop.
 */

import { automationScheduleSchema, type AutomationSchedule } from "@openwork/types/automations";
import { nextAutomationOccurrence } from "@openwork/types/automation-schedule";

export type LocalAutomationRun = {
  id: string;
  startedAt: number;
  status: "started" | "failed";
  error: string | null;
};

export type LocalAutomation = {
  id: string;
  name: string;
  instructions: string;
  schedule: AutomationSchedule;
  workspaceId: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  lastRunAt: number | null;
  nextRunAt: number | null;
  runs: LocalAutomationRun[];
};

const STORAGE_KEY = "visso.local-automations.v1";
const MAX_RUNS = 20;

let cache: LocalAutomation[] | null = null;
const listeners = new Set<() => void>();

function now() {
  return Date.now();
}

function newId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `local-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
  }
}

function nextRun(schedule: AutomationSchedule, after: number): number | null {
  try {
    return nextAutomationOccurrence(automationScheduleSchema.parse(schedule), after);
  } catch {
    return null;
  }
}

function normalize(value: LocalAutomation): LocalAutomation {
  const schedule = automationScheduleSchema.safeParse(value.schedule);
  const createdAt = typeof value.createdAt === "number" ? value.createdAt : now();
  const lastRunAt = typeof value.lastRunAt === "number" ? value.lastRunAt : null;
  const base = {
    ...value,
    createdAt,
    lastRunAt,
    runs: Array.isArray(value.runs) ? value.runs.slice(0, MAX_RUNS) : [],
  };
  if (!schedule.success) return { ...base, enabled: false, nextRunAt: null };
  const enabled = value.enabled !== false;
  const after = Math.max(lastRunAt ?? 0, createdAt);
  return {
    ...base,
    schedule: schedule.data,
    enabled,
    nextRunAt: enabled ? value.nextRunAt ?? nextRun(schedule.data, after) : null,
  };
}

function readStorage(): LocalAutomation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is LocalAutomation => Boolean(item && typeof item === "object" && "id" in item && "schedule" in item))
      .map(normalize);
  } catch {
    return [];
  }
}

function persist(next: LocalAutomation[]) {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // A full disk or a private window must not break scheduling.
    }
  }
  for (const listener of listeners) listener();
}

export function localAutomationsSnapshot(): LocalAutomation[] {
  if (cache === null) cache = readStorage();
  return cache;
}

export function subscribeLocalAutomations(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cache = readStorage();
    listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

export function createLocalAutomation(input: {
  name: string;
  instructions: string;
  schedule: AutomationSchedule;
  workspaceId: string;
}): LocalAutomation {
  const timestamp = now();
  const automation: LocalAutomation = normalize({
    id: newId(),
    name: input.name.trim(),
    instructions: input.instructions.trim(),
    schedule: input.schedule,
    workspaceId: input.workspaceId,
    enabled: true,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastRunAt: null,
    nextRunAt: null,
    runs: [],
  });
  persist([automation, ...localAutomationsSnapshot()]);
  return automation;
}

export function updateLocalAutomation(
  id: string,
  patch: Partial<Pick<LocalAutomation, "name" | "instructions" | "schedule" | "workspaceId" | "enabled">>,
): LocalAutomation | null {
  let updated: LocalAutomation | null = null;
  const next = localAutomationsSnapshot().map((automation) => {
    if (automation.id !== id) return automation;
    const enabled = patch.enabled ?? automation.enabled;
    const schedule = patch.schedule ?? automation.schedule;
    const merged = normalize({
      ...automation,
      ...patch,
      enabled,
      updatedAt: now(),
      nextRunAt: enabled ? nextRun(schedule, now()) : null,
    });
    updated = merged;
    return merged;
  });
  persist(next);
  return updated;
}

export function deleteLocalAutomation(id: string): void {
  persist(localAutomationsSnapshot().filter((automation) => automation.id !== id));
}

export function recordLocalAutomationRun(
  id: string,
  result: { status: LocalAutomationRun["status"]; error?: string | null },
): LocalAutomation | null {
  const timestamp = now();
  let updated: LocalAutomation | null = null;
  const next = localAutomationsSnapshot().map((automation) => {
    if (automation.id !== id) return automation;
    const enabled = automation.enabled && nextRun(automation.schedule, timestamp) !== null;
    const run: LocalAutomationRun = {
      id: newId(),
      startedAt: timestamp,
      status: result.status,
      error: result.error?.trim() || null,
    };
    updated = {
      ...automation,
      enabled,
      lastRunAt: timestamp,
      updatedAt: timestamp,
      nextRunAt: enabled ? nextRun(automation.schedule, timestamp) : null,
      runs: [run, ...automation.runs].slice(0, MAX_RUNS),
    };
    return updated;
  });
  persist(next);
  return updated;
}

export function dueLocalAutomations(at = now()): LocalAutomation[] {
  return localAutomationsSnapshot().filter(
    (automation) => automation.enabled && automation.nextRunAt !== null && automation.nextRunAt <= at,
  );
}

/** Coalesces every missed occurrence into one run at `at`, then schedules forward. */
export function claimLocalAutomation(id: string, at = now()): LocalAutomation | null {
  let claimed: LocalAutomation | null = null;
  const next = localAutomationsSnapshot().map((automation) => {
    if (automation.id !== id) return automation;
    claimed = {
      ...automation,
      lastRunAt: Math.max(automation.lastRunAt ?? 0, at),
      nextRunAt: nextRun(automation.schedule, at),
    };
    return claimed;
  });
  persist(next);
  return claimed;
}

export function formatLocalAutomationSchedule(schedule: AutomationSchedule): string {
  if (schedule.kind === "once") {
    return `Una vez · ${new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(schedule.at))}`;
  }
  if (schedule.kind === "daily") {
    return `Diario · ${String(schedule.hour).padStart(2, "0")}:${String(schedule.minute).padStart(2, "0")}`;
  }
  if (schedule.kind === "weekly") {
    const weekdays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    const days = schedule.daysOfWeek.map((day) => weekdays[day] ?? "").filter(Boolean).join(", ");
    return `Semanal · ${days} · ${String(schedule.hour).padStart(2, "0")}:${String(schedule.minute).padStart(2, "0")}`;
  }
  if (schedule.kind === "interval") {
    const range = `${String(schedule.startHour).padStart(2, "0")}:00–${String(schedule.endHour).padStart(2, "0")}:00`;
    return schedule.everyHours === 1 ? `Cada hora · ${range}` : `Cada ${schedule.everyHours} horas · ${range}`;
  }
  return "Solo eventos";
}

export function formatLocalAutomationTime(value: number | null): string {
  if (value === null) return "—";
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
