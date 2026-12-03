/**
 * Suggested first tasks for the Visso local workspace.
 *
 * Prompts are self-contained because they run from an empty session. They
 * follow the work map in `vectrum-shared/clientes/visso/trabajo/fichas`:
 * originación (F3), evaluación preliminar / PIN (F4), elegibilidad (F5) and
 * the investment committee report (F9). They never ask the model to invent a
 * figure: every material datum must carry a source and a date.
 */

export type VissoTaskSuggestion = {
  title: string;
  description: string;
  prompt: string;
};

export const VISSO_TASK_SUGGESTIONS: VissoTaskSuggestion[] = [
  {
    title: "Preparar una nota de inversión (PIN)",
    description: "Ordena datos, supuestos y brechas de un proyecto.",
    prompt:
      "Prepara una nota de evaluación preliminar (PIN) para el proyecto que te indique. Revisa el expediente disponible, registra datos declarados, supuestos y brechas, y señala qué falta para pasar a prefactibilidad. No inventes cifras: indica fuente y fecha de cada dato y distingue lo documentado de lo inferido.",
  },
  {
    title: "Revisar un expediente",
    description: "Detecta documentos y evidencias faltantes.",
    prompt:
      "Revisa el expediente de un proyecto de Visso con los criterios de originación (F3). Haz una lista de documentos y datos presentes, faltantes y contradictorios; separa hechos, supuestos y pendientes; y propone el siguiente paso con el responsable de aportarlo.",
  },
  {
    title: "Evaluar elegibilidad",
    description: "Contrasta metodología, geometría y línea base.",
    prompt:
      "Evalúa la elegibilidad de un proyecto ambiental para Visso. Contrasta la metodología aplicable, el área, la geometría, la línea base y los requisitos de evidencia. Si falta información, no concluyas: registra la brecha y qué fuente o persona podría resolverla.",
  },
  {
    title: "Armar informe de comité",
    description: "Estructura tesis, riesgos y condiciones de avance.",
    prompt:
      "Prepara un informe para el comité de inversiones de Visso sobre un proyecto. Incluye tesis de inversión, riesgos, condiciones de avance, fuentes y una recomendación explícita. Separa hechos, supuestos y pendientes, y cita documento y fecha cuando corresponda.",
  },
];
