import { z } from "zod";

const optionalSecret = z.string().trim().min(1).optional().or(z.literal(""));

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  MONGODB_URI: z.string().trim().min(1).optional(),
  APP_BASE_URL: z.string().url().optional(),
  SESSION_COOKIE_SECRET: optionalSecret,
  TOKEN_SIGNING_SECRET: optionalSecret,
  RESEND_API_KEY: optionalSecret,
  RESEND_WEBHOOK_SECRET: optionalSecret,
  CRON_SECRET: optionalSecret,
  R2_ACCOUNT_ID: optionalSecret,
  R2_BUCKET: optionalSecret,
  R2_ACCESS_KEY_ID: optionalSecret,
  R2_SECRET_ACCESS_KEY: optionalSecret,
  MEDIA_WORKER_SIGNING_KEY: optionalSecret,
  GOOGLE_PLACES_API_KEY: optionalSecret,
});

export const env = envSchema.parse(process.env);
