/** @jsxImportSource react */
import { createContext, useCallback, use, useMemo, useState, type ReactNode } from "react";

import { isVissoLocalMode } from "@/app/lib/visso-local";

export type ShellConfig = {
  appName: string;
  statusBar: boolean;
  sidebar: boolean;
  docsButton: boolean;
  feedbackButton: boolean;
  cloudSignin: boolean;
  welcomePage: boolean;
  starterCards: boolean;
  modelPicker: boolean;
  browser: boolean;
  addWorkspace: boolean;
  notifications: boolean;
};

export const DEFAULT_SHELL_CONFIG: ShellConfig = {
  appName: "OpenWork",
  statusBar: true,
  sidebar: true,
  docsButton: true,
  feedbackButton: true,
  cloudSignin: true,
  welcomePage: true,
  starterCards: true,
  modelPicker: true,
  browser: true,
  addWorkspace: true,
  notifications: true,
};

const STORAGE_KEY = "openwork.shell-config";

/**
 * Visso local mode is deliberately opinionated: the product is a local
 * analysis workspace, so the OpenWork account, docs and feedback surfaces are
 * not part of the shell. The flags are forced instead of merged from storage
 * so a stale OpenWork profile cannot bring the sign-in menu back.
 */
export const VISSO_LOCAL_SHELL_CONFIG: ShellConfig = {
  ...DEFAULT_SHELL_CONFIG,
  appName: "Visso",
  statusBar: false,
  docsButton: false,
  feedbackButton: false,
  cloudSignin: false,
};

function baseShellConfig(): ShellConfig {
  return isVissoLocalMode() ? VISSO_LOCAL_SHELL_CONFIG : DEFAULT_SHELL_CONFIG;
}

function readShellConfig(): ShellConfig {
  if (isVissoLocalMode()) return VISSO_LOCAL_SHELL_CONFIG;
  if (typeof window === "undefined") return DEFAULT_SHELL_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SHELL_CONFIG;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SHELL_CONFIG, ...parsed };
  } catch {
    return DEFAULT_SHELL_CONFIG;
  }
}

function writeShellConfig(config: ShellConfig): void {
  if (isVissoLocalMode() || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
  }
}

type ShellConfigContextValue = {
  config: ShellConfig;
  update: (patch: Partial<ShellConfig>) => void;
  reset: () => void;
};

const ShellConfigContext = createContext<ShellConfigContextValue | undefined>(undefined);

export function ShellConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ShellConfig>(readShellConfig);

  const update = useCallback((patch: Partial<ShellConfig>) => {
    setConfig((prev) => {
      const next = isVissoLocalMode()
        ? { ...prev, ...patch, appName: "Visso", statusBar: false, docsButton: false, feedbackButton: false, cloudSignin: false }
        : { ...prev, ...patch };
      writeShellConfig(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    const next = baseShellConfig();
    setConfig(next);
    writeShellConfig(next);
  }, []);

  const value = useMemo<ShellConfigContextValue>(
    () => ({ config, update, reset }),
    [config, update, reset],
  );

  return (
    <ShellConfigContext.Provider value={value}>
      {children}
    </ShellConfigContext.Provider>
  );
}

export function useShellConfig(): ShellConfigContextValue {
  const ctx = use(ShellConfigContext);
  if (!ctx) {
    throw new Error("useShellConfig must be used within a ShellConfigProvider");
  }
  return ctx;
}
