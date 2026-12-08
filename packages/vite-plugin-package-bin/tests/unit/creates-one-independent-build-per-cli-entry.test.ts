import assert from "node:assert/strict";
import { test } from "vitest";
import { standaloneCliBuilds } from "../../src/packageBin.ts";

test("creates one independent build per CLI entry", () => {
  const builds = standaloneCliBuilds(
    {
      alpha: "/repo/src/cli/alpha.ts",
      beta: "/repo/src/cli/beta.ts",
    },
    {},
    "/repo",
  );
  assert.deepEqual(
    builds.map(({ name }) => name),
    ["alpha", "beta"],
  );
  for (const { name, config } of builds) {
    assert.equal(config.configFile, false);
    assert.equal(config.build?.emptyOutDir, false);
    assert.equal(config.build?.outDir, "/repo/bin");
    const output = config.build?.rolldownOptions?.output;
    assert.ok(output && !Array.isArray(output));
    assert.equal(output.codeSplitting, false);
    assert.equal(output.entryFileNames, `${name}.mjs`);
    assert.equal("chunkFileNames" in output, false);
  }
});
