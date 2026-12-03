import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Next.js와 같은 .env.local을 사용한다 (drizzle-kit은 자동으로 읽지 않음).
config({ path: ".env.local" });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
