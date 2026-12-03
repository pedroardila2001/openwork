/** @jsxImportSource react */
import { useEffect, useRef } from "react";

import {
  claimLocalAutomation,
  dueLocalAutomations,
  recordLocalAutomationRun,
  type LocalAutomation,
} from "./local-automations";

const TICK_MS = 20_000;

/**
 * Mounted once by the session shell. Keeps local Automations moving while
 * Visso is open, even when the Automations page is not visible.
 */
export function LocalAutomationScheduler({
  onRun,
  enabled = true,
}: {
  onRun: (automation: LocalAutomation) => Promise<void>;
  enabled?: boolean;
}) {
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  const runningRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const tick = async () => {
      if (cancelled || runningRef.current) return;
      const due = dueLocalAutomations();
      if (!due.length) return;
      runningRef.current = true;
      try {
        for (const automation of due) {
          if (cancelled) return;
          const claimed = claimLocalAutomation(automation.id);
          if (!claimed) continue;
          try {
            await onRunRef.current(claimed);
            recordLocalAutomationRun(claimed.id, { status: "started" });
          } catch (error) {
            recordLocalAutomationRun(claimed.id, {
              status: "failed",
              error: error instanceof Error ? error.message : "No se pudo iniciar la tarea.",
            });
          }
        }
      } finally {
        runningRef.current = false;
      }
    };

    void tick();
    const interval = window.setInterval(() => void tick(), TICK_MS);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [enabled]);

  return null;
}
