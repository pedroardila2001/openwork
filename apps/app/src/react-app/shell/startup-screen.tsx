/** @jsxImportSource react */
import { use, type ReactNode } from "react";
import { isVissoLocalMode } from "@/app/lib/visso-local";
import { isOpenworkGatewayRuntime } from "@/app/lib/gateway-runtime";
import { WebStartupScreen } from "./workspace-startup-status";

export function StartupScreen({ message }: { message?: string }) {
  const vissoLocal = isVissoLocalMode();
  const text = message ?? (vissoLocal ? "Iniciando Visso" : "Starting OpenWork");
  if (isOpenworkGatewayRuntime()) return <WebStartupScreen message={text} />;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-dls-surface p-6 text-dls-primary">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center text-sm">
        <p role="status" aria-live="polite">{text}</p>
        <p className="text-dls-secondary">
          {vissoLocal
            ? "Si el inicio no termina, recarga para intentar de nuevo."
            : "If startup does not finish, reload to try again."}
        </p>
        <button
          type="button"
          className="rounded-md border border-dls-border px-3 py-2 font-medium"
          onClick={() => window.location.reload()}
        >
          {vissoLocal ? "Recargar" : "Reload"}
        </button>
      </div>
    </div>
  );
}

export function StartupApp({ startup }: { startup: Promise<ReactNode> }) {
  return use(startup);
}
