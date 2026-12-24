import { randomInt } from "node:crypto";

// Test files run in parallel against one database, so a per-file counter would clash.
export function uniquePhone() {
  return `+79${String(randomInt(1_000_000_000)).padStart(9, "0")}`;
}
