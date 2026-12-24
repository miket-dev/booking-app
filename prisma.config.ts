import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations need a direct connection; client generation must work without any URL.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  ...(url ? { datasource: { url } } : {}),
});
