import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { prisma, Prisma } from "@repo/database";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const EXCLUDED_PREFIXES = ["/api/activity-logs", "/api/auth", "/health", "/metrics", "/favicon.ico"];
const SENSITIVE_PATTERN = /pass|token|secret|auth|session|card|cookie|key|credential|otp|pin|hash/i;

const METHOD_VERBS: Record<string, string> = {
  POST: "Created",
  PUT: "Updated",
  PATCH: "Updated",
  DELETE: "Deleted",
};

const CMS_CATEGORIES: Record<string, string> = {
  notices: "Notices",
  events: "Events",
  incubations: "Startups",
  talks: "Talks",
  team: "Team",
  leadership: "Leadership",
  faqs: "FAQs",
  gallery: "Gallery",
  queries: "Queries",
  categories: "Categories",
};

const safeStr = (val: unknown, fallback = ""): string =>
  typeof val === "string" ? val.replace(/[\r\n\x00-\x1F\x7F]/g, "").slice(0, 120) : fallback;

function normalizePath(rawUrl: string): string {
  try {
    return new URL(rawUrl, "http://localhost").pathname;
  } catch {
    return rawUrl.split("?")[0] || "";
  }
}

function sanitizeDetails(
  data: unknown,
  depth = 0,
  seen = new WeakSet<object>(),
): Prisma.InputJsonValue {
  if (data === null || data === undefined) return "";
  if (typeof data === "string") {
    if (/^data:/i.test(data.trimStart())) return "[BINARY]";
    return data.length > 500 ? data.slice(0, 500) : data;
  }
  if (typeof data === "number" || typeof data === "boolean") {
    return data;
  }
  if (typeof data !== "object") return String(data);
  if (depth > 5) return "[TRUNCATED_DEPTH]";
  if (seen.has(data)) return "[CIRCULAR]";
  seen.add(data);

  if (Array.isArray(data)) {
    return data.slice(0, 20).map((item) => sanitizeDetails(item, depth + 1, seen));
  }

  const clean: Record<string, Prisma.InputJsonValue> = {};
  for (const [key, value] of Object.entries(data)) {
    clean[key] = SENSITIVE_PATTERN.test(key)
      ? "[REDACTED]"
      : sanitizeDetails(value, depth + 1, seen);
  }
  return clean;
}

export function resolveActionAndCategory(
  method: string,
  urlPath: string,
  body: Record<string, any> = {},
): { action: string; category: string } {
  const verb = METHOD_VERBS[method] || "Modified";

  // 1. Induction & Evaluation
  if (urlPath.startsWith("/api/induction")) {
    if (urlPath.includes("/create-user"))
      return { category: "Induction", action: `Converted candidate to user (${safeStr(body.name || body.email, "Selected Candidate")})` };
    if (urlPath.includes("/status"))
      return { category: "Induction", action: `Updated candidate status to "${safeStr(body.status || body.currentStatus, "Updated")}"` };
    if (urlPath.includes("/evaluate"))
      return { category: "Evaluation", action: "Submitted candidate interview evaluation" };
    if (urlPath.includes("/interviews"))
      return { category: "Evaluation", action: method === "POST" ? "Scheduled candidate interview" : "Updated interview schedule" };
    if (urlPath.includes("/rounds"))
      return { category: "Induction", action: `${verb} interview round` };
    if (urlPath.includes("/parameters"))
      return { category: "Induction", action: `${verb} evaluation parameter ${safeStr(body.parameterName)}`.trim() };
    if (urlPath.includes("/accounts"))
      return { category: "Induction", action: `${verb} induction account ${safeStr(body.name)}`.trim() };
    return { category: "Induction", action: `${verb} induction records` };
  }

  // 2. Users
  if (urlPath.startsWith("/api/users") || urlPath.startsWith("/api/admin/users")) {
    if (urlPath.includes("/me")) return { category: "Users", action: "Updated personal profile" };
    if (urlPath.includes("/ban")) {
      return {
        category: "Users",
        action: method === "DELETE" ? "Unsuspended user account" : "Suspended user account",
      };
    }
    if (method === "POST") return { category: "Users", action: `Created user ${safeStr(body.name || body.email, "member")}` };
    if (method === "DELETE") return { category: "Users", action: "Deleted user account" };
    return { category: "Users", action: "Updated user details" };
  }

  // 3. Teams & Member Requests
  if (urlPath.startsWith("/api/teams")) {
    if (urlPath.includes("/member-requests/") && urlPath.includes("/approve")) {
      return { category: "Teams", action: "Approved team member request" };
    }
    if (urlPath.includes("/member-requests/") && urlPath.includes("/reject")) {
      return { category: "Teams", action: "Rejected team member request" };
    }
    if (urlPath.includes("/members/new")) {
      return { category: "Users", action: `Added user ${safeStr(body.name || body.email, "member")} to team` };
    }
    if (urlPath.includes("/members")) {
      return {
        category: "Teams",
        action: method === "DELETE" ? "Removed member from team" : `${verb} team member`,
      };
    }
    return { category: "Teams", action: `${verb} team ${safeStr(body.name)}`.trim() };
  }

  // 4. Roles
  if (urlPath.startsWith("/api/roles")) {
    if (urlPath.includes("/permissions")) {
      return { category: "Roles", action: "Updated role permissions" };
    }
    return { category: "Roles", action: `${verb} role ${safeStr(body.name)}`.trim() };
  }

  // 5. CMS Content
  if (urlPath.startsWith("/api/cms")) {
    const section = urlPath.split("/")[3] || "content";
    const category = CMS_CATEGORIES[section.toLowerCase()] || "CMS";
    const label = safeStr(body.title || body.name || body.caption || body.question);
    return { category, action: `${verb} ${section}${label ? `: ${label}` : ""}` };
  }

  // 6. Settings & Media
  if (urlPath.startsWith("/api/settings"))
    return { category: "Settings", action: `Updated ${safeStr(body.key, "system").replace(/_/g, " ")} settings` };
  if (urlPath.startsWith("/api/upload"))
    return { category: "Media", action: method === "DELETE" ? "Deleted media" : "Uploaded media" };

  // 7. Fallback
  const segment = urlPath.replace(/^\/api\/?/, "").split("/")[0] || "General";
  const category = segment.charAt(0).toUpperCase() + segment.slice(1);
  return {
    category,
    action: `${verb} ${segment.replace(/-/g, " ")}`,
  };
}

export async function resolveUserRole(
  userId: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
  teamId?: string | null,
): Promise<string> {
  const [userRoles, teamMembership] = await Promise.all([
    db.userRole.findMany({
      where: { userId },
      select: { role: { select: { name: true } } },
    }),
    db.teamMember.findFirst({
      where: teamId ? { userId, teamId } : { userId },
      select: { position: true },
    }),
  ]);

  const roleNames = userRoles.map((ur) => ur.role.name);
  if (roleNames.some((name) => name.toLowerCase() === "super admin" || name.toLowerCase() === "super_admin")) {
    return "Super Admin";
  }
  if (teamMembership?.position) {
    return teamMembership.position;
  }
  return roleNames[0] || "Member";
}

export interface ActivityLogEntry {
  action: string;
  category: string;
  type?: string;
  status?: string;
  teamId?: string | null;
  resource?: string | null;
  targetEntity?: string | null;
  targetId?: string | null;
  details?: unknown;
  tx?: Prisma.TransactionClient;
}

export async function logActivity(request: FastifyRequest, entry: ActivityLogEntry): Promise<void> {
  (request as any).activityLogged = true;

  const actor = (request as any).user;
  const userId: string | null = actor?.id ?? null;
  const db = entry.tx ?? prisma;

  const detailsObj =
    entry.details && typeof entry.details === "object" ? (entry.details as Record<string, any>) : null;
  const rawTeamId =
    entry.teamId ??
    (typeof detailsObj?.teamId === "string" ? detailsObj.teamId : null) ??
    (typeof (request.params as any)?.teamId === "string" ? (request.params as any).teamId : null);
  const teamId = rawTeamId && rawTeamId.trim() ? rawTeamId.trim() : null;
  const resource =
    entry.resource ?? (typeof detailsObj?.resource === "string" ? detailsObj.resource : null);
  const targetEntity =
    entry.targetEntity ??
    (typeof detailsObj?.targetEntity === "string" ? detailsObj.targetEntity : null);
  const targetId =
    entry.targetId ??
    (typeof detailsObj?.targetId === "string"
      ? detailsObj.targetId
      : typeof detailsObj?.targetUserId === "string"
        ? detailsObj.targetUserId
        : null);

  const userName = userId
    ? safeStr(actor?.name || actor?.email, "Administrator")
    : "Public visitor";
  const userRole = userId ? await resolveUserRole(userId, db, teamId) : "Public";

  await db.systemActivityLog.create({
    data: {
      userId,
      teamId,
      userName,
      userRole: safeStr(userRole, "Member"),
      resource,
      action: entry.action,
      targetEntity,
      targetId,
      category: entry.category,
      type: entry.type ?? "user-action",
      status: entry.status ?? "Completed",
      ...(entry.details !== undefined ? { details: sanitizeDetails(entry.details) } : {}),
      timestamp: new Date(),
    },
  });
}

export function registerActivityLogger(app: FastifyInstance) {
  app.addHook("onResponse", async (request: FastifyRequest, reply: FastifyReply) => {
    const method = request.method.toUpperCase();
    if (!MUTATION_METHODS.has(method) || reply.statusCode < 200 || reply.statusCode >= 400) return;
    if ((request as any).activityLogged) return;

    const urlPath = normalizePath(request.url || "");
    if (EXCLUDED_PREFIXES.some((prefix) => urlPath === prefix || urlPath.startsWith(`${prefix}/`))) return;

    (request as any).activityLogged = true;

    try {
      const reqUser = (request as any).user;
      const userId: string | null = reqUser?.id ?? null;
      let userName: string = reqUser?.name || reqUser?.email || "Administrator";

      if (!userId) {
        userName = "Public visitor";
      }

      const body = (request.body as Record<string, any>) || {};
      const params = (request.params as Record<string, any>) || {};
      const rawTeamId =
        typeof params.teamId === "string"
          ? params.teamId
          : typeof body.teamId === "string"
            ? body.teamId
            : null;
      const userRole = userId ? await resolveUserRole(userId, prisma, rawTeamId) : "Public";
      const { action, category } = resolveActionAndCategory(method, urlPath, body);

      const details: Prisma.InputJsonObject = {
        method,
        path: urlPath,
        params: sanitizeDetails(request.params ?? {}),
        query: sanitizeDetails(request.query ?? {}),
        ...(userId ? { body: sanitizeDetails(body) } : {}),
        statusCode: reply.statusCode,
      };

      await prisma.systemActivityLog.create({
        data: {
          userId,
          teamId: rawTeamId,
          userName: safeStr(userName, userId ? "Administrator" : "Public visitor"),
          userRole: safeStr(userRole, "Public"),
          action,
          category,
          type: "admin-action",
          status: "Completed",
          details,
          timestamp: new Date(),
        },
      });
    } catch (err) {
      request.log.error(err, "[ActivityLogger] Failed to write system activity log");
    }
  });
}