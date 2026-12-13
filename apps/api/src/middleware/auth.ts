import type { FastifyRequest, FastifyReply } from "fastify";
import { auth } from "@repo/auth/server";

async function resolveSessionFromRequest(request: FastifyRequest) {
  const webHeaders = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (typeof value === "string") {
      webHeaders.append(key, value);
    } else if (Array.isArray(value)) {
      value.forEach((v) => webHeaders.append(key, v));
    }
  }

  const session = await auth.api.getSession({
    headers: webHeaders,
  });

  if (
    session &&
    session.user &&
    !(session.user as any).banned &&
    (!session.session?.expiresAt || new Date(session.session.expiresAt) > new Date())
  ) {
    return { user: session.user, session: session.session };
  }

  return null;
}

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const resolved = await resolveSessionFromRequest(request);
    if (resolved) {
      (request as any).user = resolved.user;
      (request as any).session = resolved.session;
      return;
    }

    return reply.status(401).send({ error: "Unauthorized" });
  } catch (error: any) {
    request.log.error(error, "[requireAuth] error verifying session");
    return reply.status(401).send({ error: "Unauthorized" });
  }
}

export async function optionalAuth(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const resolved = await resolveSessionFromRequest(request);
    if (resolved) {
      (request as any).user = resolved.user;
      (request as any).session = resolved.session;
    }
  } catch {
    // optionalAuth does not block
  }
}

