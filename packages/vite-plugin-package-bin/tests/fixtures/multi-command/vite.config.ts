import { defineConfig } from "vite";
import { packageBinBuild } from "../../../src/index.ts";

export default defineConfig({
  plugins: [
    packageBinBuild({
      emptyOutDir: true,
      outDir: "dist/bin",
      sources: {
        toolkit: "src/commands/main.ts",
        "check-dist": "src/commands/check-dist.ts",
      },
    }),
  ],
});
