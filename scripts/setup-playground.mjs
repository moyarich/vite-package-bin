import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 24 || (major === 24 && minor < 11)) {
  throw new Error(
    "The MoyaForge playground requires Node.js 24.11.0 or newer.",
  );
}

const root = resolve(import.meta.dirname, "..");
const app = resolve(root, "apps/playground");
mkdirSync(app, { recursive: true });

function npm(args, cwd = root) {
  const result = spawnSync("npm", args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(resolve(app, "package.json"))) {
  npm(
    [
      "exec",
      "--yes",
      "--package=@moyarich/moyaforge-cli@0.2.0",
      "--",
      "moyaforge",
      "init",
      "--template",
      "playground",
      "--no-search",
      "--docs-dir",
      "../../docs",
    ],
    app,
  );
}
npm(["install"], app);
