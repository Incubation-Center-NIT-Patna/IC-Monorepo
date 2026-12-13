import Fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import fastifyCors from "@fastify/cors";
import fastifyJwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart";
import fastifyRateLimit from "@fastify/rate-limit";
import { env } from "./env";
import { registerRoutes } from "./routes";
import { registerActivityLogger } from "./middleware/activity-logger";

export function buildApp() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === "production" ? "info" : "debug",
      redact: {
        paths: [
          "req.headers.cookie",
          "req.headers.authorization",
          "*.token",
          "*.password",
          "*.secret",
          "*.claimToken",
        ],
        censor: "[REDACTED]",
      },
    },
    trustProxy: true,
    bodyLimit: 1024 * 1024, // 1 MB JSON/text body limit
  });

  app.register(fastifyCors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      const allowed = Array.isArray(env.CORS_ORIGIN)
        ? env.CORS_ORIGIN
        : String(env.CORS_ORIGIN || "").split(",").map((s: string) => s.trim()).filter(Boolean);
      if (allowed.includes(origin)) {
        return cb(null, true);
      }
      if (
        env.NODE_ENV !== "production" &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
      ) {
        return cb(null, true);
      }
      cb(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  });

  app.register(fastifyCookie);

  // Allow empty or whitespace-only bodies when Content-Type is application/json
  app.addContentTypeParser(
    "application/json",
    { parseAs: "string" },
    (_req, body, done) => {
      const str = (body as string)?.trim();
      if (!str) {
        done(null, {});
        return;
      }
      try {
        done(null, JSON.parse(str));
      } catch (err: any) {
        err.statusCode = 400;
        done(err, undefined);
      }
    },
  );

  app.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    cookie: { cookieName: "auth_token", signed: false },
  });

  app.register(fastifyMultipart, {
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  });

  // Global registration only - `global: false` means no route is limited
  // unless it opts in via `{ config: { rateLimit: {...} } }`.
  app.register(fastifyRateLimit, { global: false });

  // Security headers on every response
  app.addHook("onSend", async (_request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    reply.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    if (env.NODE_ENV === "production") {
      reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
  });

  // Global Error Handler
  app.setErrorHandler((error: any, request, reply) => {
    const statusCode = Number(error?.statusCode);
    if (statusCode >= 400 && statusCode < 500) {
      return reply.status(statusCode).send({
        error: typeof error?.message === "string" && error.message ? error.message : "Bad Request",
      });
    }

    // Log unexpected exceptions
    request.log.error(error);

    // Obfuscate stack trace and normalize JSON response
    return reply.status(500).send({
      error: "Internal Server Error",
    });
  });

  registerActivityLogger(app);

  registerRoutes(app);

  return app;
}
