export const POSITION_PRESETS = {
  OPERATIONAL: ["Lead", "Co-Lead", "Member"],
  GLOBAL: [
    "President",
    "Vice President",
    "Secretary",
    "Club Secretary",
    "Joint Secretary",
    "Treasurer",
    "Coordinator",
    "Co-Coordinator",
    "Member",
  ],
  FACULTY: ["Professor in Charge", "Co PI Patna", "Co PI Bihta", "Faculty Mentor"],
} as const;

export const LEAD_POSITIONS: ReadonlySet<string> = new Set([
  "lead",
  "president",
  "secretary",
  "club secretary",
  "professor in charge",
  "professor-in-charge",
]);

export const CO_LEAD_POSITIONS: ReadonlySet<string> = new Set([
  "co-lead",
  "colead",
  "vice president",
  "joint secretary",
  "treasurer",
  "coordinator",
  "co-coordinator",
  "co pi patna",
  "co pi bihta",
]);

/**
 * Returns the hierarchical rank for a team position:
 * - 3: Lead-tier (Lead, President, Secretary, Club Secretary, Professor in Charge)
 * - 2: Co-Lead-tier (Co-Lead, Vice President, Joint Secretary, Treasurer, Coordinator, Co-Coordinator, Co PI Patna, Co PI Bihta)
 * - 1: Member-tier (Member, Faculty Mentor, or unknown/empty)
 */
export type TeamPosition = "LEAD" | "CO_LEAD" | "MEMBER";

export function getPositionRank(position?: string | null): number {
  const norm = (position || "member").trim().toLowerCase();
  if (LEAD_POSITIONS.has(norm)) return 3;
  if (CO_LEAD_POSITIONS.has(norm)) return 2;
  return 1;
}

export function getPositionRole(position?: string | null): TeamPosition {
  const rank = getPositionRank(position);
  if (rank >= 3) return "LEAD";
  if (rank === 2) return "CO_LEAD";
  return "MEMBER";
}
