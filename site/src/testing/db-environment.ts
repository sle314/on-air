import { inject, vi } from "vitest";

// Skipped suites still import the client, which refuses to load without some URL.
process.env.DATABASE_URL = inject("databaseUrl") ?? "postgres://skipped@localhost/skipped";
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
