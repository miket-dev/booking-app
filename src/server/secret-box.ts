import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getEnv } from "@/lib/env";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

const getKey = () => Buffer.from(getEnv().WEBHOOK_SECRET_KEY, "base64");

/** For secrets that must be read back: a copy of the database alone does not reveal them. */
export function encrypt(text: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

/** Null when the value was changed or encrypted with another key. */
export function decrypt(stored: string): string | null {
  const bytes = Buffer.from(stored, "base64");
  if (bytes.length < IV_LENGTH + TAG_LENGTH) return null;
  const iv = bytes.subarray(0, IV_LENGTH);
  const tag = bytes.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, getKey(), iv, { authTagLength: TAG_LENGTH });
  decipher.setAuthTag(tag);
  try {
    const data = bytes.subarray(IV_LENGTH + TAG_LENGTH);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
