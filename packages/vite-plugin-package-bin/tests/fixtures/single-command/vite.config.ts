import { defineConfig } from "vite";
import { packageBinBuild } from "../../../src/index.ts";

export default defineConfig({
  plugins: [
    packageBinBuild({
      emptyOutDir: true,
      outDir: "dist/bin",
      sources: { "hello-cli": "src/main.ts" },
    }),
  ],
});
