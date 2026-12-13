import nodemailer from "nodemailer";
import { env } from "../env";

export class EmailDeliveryError extends Error {
  readonly code: "SMTP_NOT_CONFIGURED" | "SMTP_SEND_FAILED";

  constructor(code: "SMTP_NOT_CONFIGURED" | "SMTP_SEND_FAILED", message: string) {
    super(message);
    this.code = code;
  }
}

export interface SendVerificationEmailParams {
  to: string;
  name: string;
  verificationUrl: string;
  expiresHours: number;
}

export const mailer = {
  isConfigured(): boolean {
    return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
  },

  async sendCandidateVerificationEmail(params: SendVerificationEmailParams): Promise<void> {
    if (!this.isConfigured()) {
      throw new EmailDeliveryError(
        "SMTP_NOT_CONFIGURED",
        "SMTP email delivery is not configured on the server.",
      );
    }

    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });

    try {
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: params.to,
        subject: "Verify your Incubation Center Admin Portal account",
        text: [
          `Hello ${params.name},`,
          "",
          "Your Incubation Center Admin Portal account has been created.",
          `Please verify your email address within ${params.expiresHours} hours using the link below:`,
          params.verificationUrl,
          "",
          "If you did not apply to the Incubation Center, you can ignore this email.",
        ].join("\n"),
        html: [
          `<p>Hello ${escapeHtml(params.name)},</p>`,
          "<p>Your Incubation Center Admin Portal account has been created.</p>",
          `<p>Please verify your email address within <strong>${params.expiresHours} hours</strong> by clicking the link below:</p>`,
          `<p><a href="${escapeHtml(params.verificationUrl)}">Verify Email Address</a></p>`,
          "<p>If you did not apply to the Incubation Center, you can ignore this email.</p>",
        ].join(""),
      });
    } catch {
      throw new EmailDeliveryError(
        "SMTP_SEND_FAILED",
        "Failed to deliver verification email via SMTP.",
      );
    }
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
