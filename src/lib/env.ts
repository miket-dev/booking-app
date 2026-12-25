import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  SESSION_SECRET: z.string().min(32),
  // 32 bytes in base64; encrypts webhook secrets in the database.
  WEBHOOK_SECRET_KEY: z
    .base64()
    .refine((value) => Buffer.from(value, "base64").length === 32),
  OTP_TEST_CODE: z.string().regex(/^\d{4}$/),
  // Public address of this site, used in client links and webhook calls.
  APP_URL: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
});

let cached: z.infer<typeof schema> | undefined;

// Reports variable names only, so secret values never reach the logs.
export function getEnv() {
  if (cached) return cached;
  // Vercel knows the address of the project, so the first deployment does not need APP_URL.
  const { VERCEL_ENV, VERCEL_BRANCH_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  // A preview has its own data, so its links must not lead to production.
  const host = VERCEL_ENV === "preview" ? VERCEL_BRANCH_URL : VERCEL_PROJECT_PRODUCTION_URL;
  const APP_URL = process.env.APP_URL || (host && `https://${host}`);
  const result = schema.safeParse({ ...process.env, APP_URL });
  if (!result.success) {
    const names = new Set(result.error.issues.map((issue) => issue.path.join(".")));
    throw new Error(`Missing or invalid environment variables: ${[...names].join(", ")}`);
  }
  cached = result.data;
  return cached;
}
