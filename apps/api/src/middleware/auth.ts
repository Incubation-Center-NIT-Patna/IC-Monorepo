import type { FastifyRequest, FastifyReply } from "fastify";
import { auth } from "@repo/auth/server";
import { prisma } from "@repo/database";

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

export async function requireAdminPortalAuth(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const resolved = await resolveSessionFromRequest(request);
    if (!resolved) {
      return reply.status(401).send({ error: "Unauthorized" });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: resolved.user.id },
      select: { userType: true, banned: true },
    });

    if (!dbUser) {
      return reply.status(401).send({ error: "Unauthorized" });
    }

    if (dbUser.banned) {
      return reply.status(403).send({
        error: "Forbidden: Account is suspended or banned.",
      });
    }

    if (dbUser.userType !== "ADMIN_USER") {
      return reply.status(403).send({
        error:
          "Forbidden: Admin Portal access is restricted to authorized administrative accounts.",
      });
    }

    (request as any).user = {
      ...resolved.user,
      userType: dbUser.userType,
    };
    (request as any).session = resolved.session;
    return;
  } catch (error: any) {
    request.log.error(
      error,
      "[requireAdminPortalAuth] error verifying session",
    );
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

