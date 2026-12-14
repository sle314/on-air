import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/*.test.{ts,tsx}"] } },
      {
        extends: true,
        test: { name: "db", include: ["tests/db/*.test.ts"], globalSetup: ["tests/db/setup.ts"] },
      },
    ],
  },
});
