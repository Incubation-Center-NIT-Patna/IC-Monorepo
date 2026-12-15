export interface FunctionalModuleDefinition {
  readonly id: string;
  readonly label: string;
  readonly exceptional: readonly string[];
}

/**
 * Strictly 8 assignable functional modules across the Incubation Center platform.
 * System-level administration (users, teams, roles, settings, activity logs)
 * is never assignable as a functional team resource.
 */
export const FUNCTIONAL_MODULES: readonly FunctionalModuleDefinition[] = [
  { id: "cms_incubations", label: "Incubation", exceptional: ["approve"] },
  { id: "induction", label: "Induction", exceptional: ["approve"] },
  { id: "cms_notices", label: "Notices", exceptional: ["publish"] },
  { id: "cms_faqs", label: "FAQs", exceptional: [] },
  { id: "cms_queries", label: "Queries", exceptional: [] },
  { id: "cms_talks", label: "Entrepreneur Talks", exceptional: [] },
  { id: "cms_events", label: "Events", exceptional: ["check_in"] },
  { id: "cms_gallery", label: "Gallery", exceptional: [] },
] as const;

export const FUNCTIONAL_RESOURCE_IDS: ReadonlySet<string> = new Set(
  FUNCTIONAL_MODULES.map((m) => m.id),
);

export const FUNCTIONAL_RESOURCE_LABELS: Readonly<Record<string, string>> =
  Object.fromEntries(FUNCTIONAL_MODULES.map((m) => [m.id, m.label]));

export function isFunctionalResource(resource: string): boolean {
  return FUNCTIONAL_RESOURCE_IDS.has(resource);
}
