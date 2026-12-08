import assert from "node:assert/strict";
import { test } from "vitest";
import { standaloneCliBuilds } from "../../src/packageBin.ts";

test("preserves CLI build options", () => {
  const [build] = standaloneCliBuilds(
    { demo: "/repo/demo.ts" },
    {
      outDir: "dist/bin",
      target: "node24",
      sourcemap: true,
      minify: true,
      external: ["commander"],
    },
    "/repo",
  );
  assert.equal(build.config.build?.outDir, "/repo/dist/bin");
  assert.equal(build.config.build?.target, "node24");
  assert.equal(build.config.build?.sourcemap, true);
  assert.equal(build.config.build?.minify, true);
  const external = build.config.build?.rolldownOptions?.external;
  assert.ok(Array.isArray(external));
  assert.equal(external.at(-1), "commander");
});
