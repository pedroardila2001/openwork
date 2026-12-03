/** @jsxImportSource react */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Blocks, FileText, Plus, RefreshCw, Search } from "lucide-react";

import type { OpenworkWorkspaceCatalogEntry } from "@/app/lib/openwork-server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { openTargetFromWorkspaceFile, type OpenTarget } from "@/react-app/domains/session/artifacts/open-target";
import { ArtifactPanel } from "@/react-app/domains/session/artifacts/artifact-panel";
import { useWorkspace } from "@/react-app/shell/workspace-provider";

const VISSO_ARTIFACT_PROMPT =
  "Crea un artefacto en este espacio de trabajo. Guarda el resultado como un archivo HTML o Markdown dentro de la carpeta `artefactos/` y muéstrame el resultado. El artefacto debe ser útil para Visso: ";

const INTERNAL_SEGMENTS = new Set([
  ".git",
  ".opencode",
  ".next",
  ".turbo",
  ".cache",
  "node_modules",
  "dist",
  "build",
]);

const VISIBLE_PREVIEWS = new Set<OpenTarget["preview"]>([
  "markdown",
  "html",
  "pdf",
  "image",
  "sheet",
  "slides",
  "document",
  "text",
]);

type ArtifactFile = {
  entry: OpenworkWorkspaceCatalogEntry;
  target: OpenTarget;
};

function isInternalPath(path: string) {
  return path.split("/").some((segment) => INTERNAL_SEGMENTS.has(segment));
}

function fileLabel(path: string) {
  return path.split("/").filter(Boolean).pop() ?? path;
}

function folderLabel(path: string) {
  const parts = path.split("/").filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join(" / ") : "Raíz del espacio";
}

function updatedLabel(value: number) {
  try {
    return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(new Date(value));
  } catch {
    return "";
  }
}

export function LocalArtifactsPage({ onCreateApp }: { onCreateApp: (prompt: string) => Promise<void> }) {
  const { openworkServerClient, workspaceId, selectedWorkspaceRoot } = useWorkspace();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<OpenTarget | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const enabled = Boolean(openworkServerClient && workspaceId);
  const query = useQuery({
    queryKey: ["visso-local-artifacts", workspaceId] as const,
    enabled,
    queryFn: () => openworkServerClient!.listWorkspaceFiles(workspaceId),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });

  const files = useMemo<ArtifactFile[]>(() => {
    const entries = query.data?.items ?? [];
    return entries
      .filter((entry) => entry.kind === "file" && !isInternalPath(entry.path))
      .flatMap((entry) => {
        const target = openTargetFromWorkspaceFile(entry.path, { size: entry.size, updatedAt: entry.mtimeMs });
        return target && VISIBLE_PREVIEWS.has(target.preview) ? [{ entry, target }] : [];
      })
      .sort((left, right) => right.entry.mtimeMs - left.entry.mtimeMs);
  }, [query.data]);

  const matching = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase();
    if (!normalized) return files;
    return files.filter(({ entry }) => entry.path.toLocaleLowerCase().includes(normalized));
  }, [files, search]);

  const selectedId = selected?.id ?? null;

  const create = async () => {
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      await onCreateApp(VISSO_ARTIFACT_PROMPT);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "No se pudo abrir la conversación. Intenta de nuevo.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-visso-local-artifacts>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="min-w-0">
          <h1 className="text-sm font-medium">Artefactos</h1>
          <p className="text-xs text-muted-foreground">
            Documentos y vistas generadas en este espacio de trabajo. Todo queda en tu equipo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
            <RefreshCw className={query.isFetching ? "size-4 animate-spin" : "size-4"} />
            Actualizar
          </Button>
          <Button size="sm" disabled={creating} onClick={() => void create()}>
            <Plus className="size-4" />
            {creating ? "Abriendo…" : "Nuevo artefacto"}
          </Button>
        </div>
      </div>

      {createError ? <p role="alert" className="px-5 pt-3 text-sm text-destructive">{createError}</p> : null}
      {query.isError ? (
        <div className="flex items-center gap-3 px-5 pt-3">
          <p role="alert" className="text-sm">No se pudieron cargar los artefactos del espacio de trabajo.</p>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Reintentar</Button>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1">
        <section
          aria-label="Artefactos del espacio de trabajo"
          className={`w-full min-w-0 shrink-0 overflow-y-auto border-border p-4 md:w-80 md:border-r ${selected ? "hidden md:block" : ""}`}
        >
          <div className="relative mb-4">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Buscar artefactos"
              placeholder="Buscar artefactos"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              className="ps-8"
            />
          </div>

          {query.isPending ? (
            <div role="status" aria-label="Cargando artefactos" className="space-y-3">
              <Skeleton className="h-4 w-24" />
              {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-14 w-full" />)}
            </div>
          ) : matching.length ? (
            <ul className="space-y-1">
              {matching.map(({ entry, target }) => {
                const active = selectedId === target.id;
                return (
                  <li key={entry.path}>
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => setSelected(target)}
                      className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-muted" : ""}`}
                    >
                      <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{fileLabel(entry.path)}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{folderLabel(entry.path)}</span>
                      </span>
                      <span className="shrink-0 pt-0.5 text-[10px] text-muted-foreground">{updatedLabel(entry.mtimeMs)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-3 px-3 py-12 text-center">
              <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Blocks className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium">{files.length ? "No hay coincidencias" : "Aún no hay artefactos"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {files.length
                    ? "Prueba con otro nombre o carpeta."
                    : "Pídele al agente que cree un documento o una vista y aparecerá aquí."}
                </p>
              </div>
              {!files.length ? (
                <Button size="sm" variant="outline" disabled={creating} onClick={() => void create()}>
                  <Plus className="size-4" />
                  Crear el primero
                </Button>
              ) : null}
            </div>
          )}
        </section>

        {selected && openworkServerClient && workspaceId ? (
          <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={`Vista previa de ${selected.name}`}>
            <ArtifactPanel
              sessionId="visso-local-artifacts"
              tab={{ id: selected.id, type: "artifact", label: selected.name, preview: selected.preview, target: selected }}
              client={openworkServerClient}
              workspaceId={workspaceId}
              workspaceRoot={selectedWorkspaceRoot}
              onClose={() => setSelected(null)}
              isLocalWorkspace={false}
              showWorkspaceTree={false}
            />
          </section>
        ) : (
          <div className="hidden min-w-0 flex-1 items-center justify-center p-6 md:flex">
            <div className="max-w-sm text-center">
              <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Blocks className="size-6" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium">Selecciona un artefacto para abrirlo</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Documentos, hojas de cálculo, presentaciones, PDF e imágenes de este espacio de trabajo.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
