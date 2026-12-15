import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { inductionService } from "../induction.service";

const verifySchema = z.object({
  token: z.string().min(32, "Invalid verification token").max(256).trim(),
});

const resendSchema = z.object({
  email: z.string().email("Valid email address is required").trim().toLowerCase(),
});

export const publicCandidateVerificationRoutes: FastifyPluginAsync = async (app) => {
  // POST /api/public/candidate-verification/verify
  app.post(
    "/candidate-verification/verify",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const parsed = verifySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      try {
        await inductionService.verifyCandidateClaimToken(parsed.data.token);
        return reply.send({
          success: true,
          message: "Email verified successfully. You may now sign in with Google.",
        });
      } catch (err: any) {
        const status = err?.statusCode || 400;
        return reply.status(status).send({
          success: false,
          error: err?.message || "Invalid or expired verification token.",
        });
      }
    },
  );

  // POST /api/public/candidate-verification/resend
  app.post(
    "/candidate-verification/resend",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "5 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = resendSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      try {
        await inductionService.resendCandidateVerification(parsed.data.email);
      } catch (err: any) {
        request.log.warn(
          { code: err?.code },
          "[CandidateVerification] Resend email delivery failed",
        );
      }

      // Generic non-enumerating response
      return reply.send({
        success: true,
        message:
          "If an unverified candidate account exists for this email, a verification link has been sent.",
      });
    },
  );
};
