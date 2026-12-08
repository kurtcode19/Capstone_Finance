import dotenv from "dotenv";
import { initDb } from "../server/db.js";

dotenv.config();

async function main() {
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  if (isProd && !process.env.TURSO_DATABASE_URL?.trim()) {
    console.log(
      "[migrate] TURSO_DATABASE_URL not set during build — skipping build-time migration (will initialize on first request)."
    );
    return;
  }

  // Always run full migration check when invoked explicitly
  delete process.env.SKIP_RUNTIME_MIGRATE;
  await initDb();
  console.log("[migrate] Database schema is up to date.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[migrate] Migration failed:", err);
    process.exit(1);
  });
