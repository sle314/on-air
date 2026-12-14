import { defineConfig } from "drizzle-kit";

const url = process.env.DRIZZLE_DATABASE_URL;
if (!url) throw new Error("Run `pnpm db:pull`: it builds the database to pull from.");

// Only pulls the schema the pipeline's migrations made; drizzle-kit never migrates anything.
export default defineConfig({
  dialect: "postgresql",
  out: process.env.DRIZZLE_OUT ?? "src/db",
  schemaFilter: ["public"],
  tablesFilter: ["!schema_migrations"],
  dbCredentials: { url },
});
