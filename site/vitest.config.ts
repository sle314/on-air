import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

/** Tests that need the test database are named `*.db.test.ts`, beside the code they test. */
const DATABASE_TESTS = "src/**/*.db.test.ts";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": path("./src") } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}", "lint/**/*.test.ts", "scripts/**/*.test.ts"],
          exclude: [...configDefaults.exclude, DATABASE_TESTS],
        },
      },
      {
        extends: true,
        resolve: { alias: { "server-only": path("./src/testing/server-only.ts") } },
        test: {
          name: "db",
          include: [DATABASE_TESTS],
          globalSetup: ["src/testing/db-setup.ts"],
          setupFiles: ["src/testing/db-environment.ts"],
        },
      },
    ],
  },
});
