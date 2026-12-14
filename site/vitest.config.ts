import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": path("./src") } },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/*.test.{ts,tsx}"] } },
      {
        extends: true,
        resolve: { alias: { "server-only": path("./tests/db/server-only.ts") } },
        test: {
          name: "db",
          include: ["tests/db/*.test.ts"],
          globalSetup: ["tests/db/setup.ts"],
          setupFiles: ["tests/db/environment.ts"],
        },
      },
    ],
  },
});
