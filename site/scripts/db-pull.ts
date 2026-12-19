import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adminUrl } from "./lib/env";
import { dropDatabase, loadSampleDatabase, scratchName } from "./lib/fixtures";

const PULLED = ["schema.ts", "relations.ts"];

/** Pulls from a database the current migrations just built, so it can never be stale. */
async function pull(out: string): Promise<void> {
  const name = scratchName("site_schema");
  const databaseUrl = await loadSampleDatabase(adminUrl, name);
  try {
    execFileSync("pnpm", ["exec", "drizzle-kit", "pull"], {
      stdio: ["ignore", "ignore", "inherit"],
      env: { ...process.env, DRIZZLE_OUT: out, DRIZZLE_DATABASE_URL: databaseUrl },
    });
  } finally {
    await dropDatabase(adminUrl, name);
  }
  // drizzle-kit also writes a migration and its snapshot; the pipeline owns migrations.
  rmSync(join(out, "meta"), { recursive: true, force: true });
  execFileSync("find", [out, "-maxdepth", "1", "-name", "*.sql", "-delete"]);
  for (const file of PULLED) {
    const path = join(out, file);
    writeFileSync(path, inOneOrder(readFileSync(path, "utf8")));
  }
}

/** drizzle-kit lists tables in whatever order the database hands them over, which varies
 * between runs; sorted, two pulls of one schema always read the same. */
function inOneOrder(pulled: string): string {
  const first = pulled.indexOf("export const ");
  const header = pulled
    .slice(0, first)
    .replace(
      /import \{ ([^}]*) \} from/g,
      (_, names: string) => `import { ${names.split(", ").toSorted().join(", ")} } from`,
    );
  const blocks = pulled
    .slice(first)
    .trimEnd()
    .split(/\n\n(?=export const )/)
    .toSorted();
  return `${header}${blocks.join("\n\n")}\n`;
}

if (process.argv.includes("--check")) {
  const fresh = mkdtempSync(join(tmpdir(), "site-schema-"));
  try {
    await pull(fresh);
    const drifted = PULLED.filter(
      (file) =>
        spawnSync(
          "git",
          ["diff", "--no-index", "--exit-code", join("src/db", file), join(fresh, file)],
          {
            stdio: "inherit",
          },
        ).status !== 0,
    );
    if (drifted.length) {
      console.error(
        "src/db differs from the migrations: run `pnpm db:pull` and commit the result.",
      );
      process.exitCode = 1;
    } else {
      console.log("The committed schema matches the migrations.");
    }
  } finally {
    rmSync(fresh, { recursive: true, force: true });
  }
} else {
  await pull("src/db");
}
