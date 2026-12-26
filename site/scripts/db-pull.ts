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
    .map(withSortedRelations)
    .map(withSortedKeyColumns)
    .toSorted();
  return `${header}${blocks.join("\n\n")}\n`;
}

/** A relations block with its entries by name: drizzle-kit lists them, too, in the order the
 * database hands over the foreign keys. */
function withSortedRelations(block: string): string {
  const opened = block.match(/^.*=> \(\{\n/);
  const closing = "\n}));";
  if (!opened || !block.endsWith(closing)) return block;
  const body = block.slice(opened[0].length, -closing.length);
  // One level in, by tab or spaces: deeper lines continue the entry above them.
  const entries = body.split(/\n(?=(?:\t| {4})\w+: )/).toSorted();
  return `${opened[0]}${entries.join("\n")}${closing}`;
}

/** A table block with the columns of each composite primary key and unique constraint by
 * name: drizzle-kit lists them in the order the database hands them over as well. The site
 * reads through plain SQL, so the order in a key never reaches a query. */
function withSortedKeyColumns(block: string): string {
  const sorted = (columns: string) => columns.split(", ").toSorted().join(", ");
  return block
    .replace(
      /primaryKey\(\{ columns: \[([^\]]*)\]/g,
      (_, columns: string) => `primaryKey({ columns: [${sorted(columns)}]`,
    )
    .replace(
      /(unique\("[^"]*"\)\.on)\(([^)]*)\)/g,
      (_, unique: string, columns: string) => `${unique}(${sorted(columns)})`,
    );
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
