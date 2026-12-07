import { defineConfig } from "vite";
import { packageBin } from "../../../src/index.ts";

export default defineConfig({
  plugins: [
    packageBin({
      emptyOutDir: true,
      outDir: "dist/bin",
      sources: {
        toolkit: "src/commands/main.ts",
        "check-dist": "src/commands/check-dist.ts",
      },
    }),
  ],
});
