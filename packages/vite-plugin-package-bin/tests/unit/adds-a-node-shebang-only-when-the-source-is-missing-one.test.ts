import assert from "node:assert/strict";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "../fixtures/test.ts";
import {
  standaloneCliBuilds,
  validatePackageBins,
} from "../../src/packageBin.ts";

test("adds a Node shebang only when the source is missing one", async ({ root }) => {
  const withShebang = join(root, "with-shebang.ts");
  const withoutShebang = join(root, "without-shebang.ts");
  await writeFile(withShebang, "#!/usr/bin/env node\nconsole.log('with');\n");
  await writeFile(withoutShebang, "console.log('without');\n");
  const builds = standaloneCliBuilds(
    {
      "with-shebang": withShebang,
      "without-shebang": withoutShebang,
    },
    {},
    root,
  );
  for (const { name, config } of builds) {
    const output = config.build?.rolldownOptions?.output;
    assert.ok(output && !Array.isArray(output));
    assert.equal(typeof output.postBanner, "function");
    if (typeof output.postBanner !== "function")
      throw new TypeError("Expected Rolldown postBanner to be a function.");
    const banner = await output.postBanner({} as never);
    assert.equal(
      banner,
      name === "with-shebang" ? "" : "#!/usr/bin/env node",
    );
  }
});
