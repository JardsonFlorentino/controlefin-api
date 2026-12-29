import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outDir = path.join(rootDir, "dist-lambda");
const bundlePath = path.join(outDir, "lambda.js");
const prismaEngineName = "libquery_engine-rhel-openssl-3.0.x.so.node";
const prismaEngineSrc = path.join(rootDir, "src", "generated", "prisma", prismaEngineName);
const prismaEngineDest = path.join(outDir, prismaEngineName);
const zipPath = path.join(outDir, "controlefin-api-lambda.zip");
const MAX_ZIP_SIZE_MB = 50;

async function main() {
  if (!fs.existsSync(prismaEngineSrc)) {
    throw new Error(
      `Prisma Linux query engine not found at ${prismaEngineSrc}. Run "prisma generate" first.`,
    );
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  await build({
    entryPoints: [path.join(rootDir, "src", "lambda.ts")],
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    mainFields: ["main", "module"],
    conditions: ["require", "node"],
    outfile: bundlePath,
    sourcemap: false,
    logLevel: "info",
  });

  fs.copyFileSync(prismaEngineSrc, prismaEngineDest);

  if (process.platform === "win32") {
    const escapedBundle = bundlePath.replace(/'/g, "''");
    const escapedEngine = prismaEngineDest.replace(/'/g, "''");
    const escapedZip = zipPath.replace(/'/g, "''");
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Compress-Archive -Path '${escapedBundle}','${escapedEngine}' -DestinationPath '${escapedZip}' -Force`,
      ],
      { stdio: "inherit" },
    );
  } else {
    execFileSync("zip", ["-j", zipPath, bundlePath, prismaEngineDest], {
      stdio: "inherit",
    });
  }

  const stats = fs.statSync(zipPath);
  const sizeMB = stats.size / (1024 * 1024);

  console.log(`Lambda package created: ${zipPath} (${sizeMB.toFixed(2)} MB)`);

  if (sizeMB > MAX_ZIP_SIZE_MB) {
    throw new Error(
      `Lambda package exceeds ${MAX_ZIP_SIZE_MB} MB direct upload limit (${sizeMB.toFixed(2)} MB).`,
    );
  }
}

main().catch((err) => {
  console.error("Failed to build Lambda package:", err);
  process.exit(1);
});
