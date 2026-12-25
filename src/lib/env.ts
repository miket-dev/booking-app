import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  SESSION_SECRET: z.string().min(32),
  OTP_TEST_CODE: z.string().regex(/^\d{4}$/),
});

let cached: z.infer<typeof schema> | undefined;

// Reports variable names only, so secret values never reach the logs.
export function getEnv() {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Missing or invalid environment variables: ${names.join(", ")}`);
  }
  cached = result.data;
  return cached;
}
