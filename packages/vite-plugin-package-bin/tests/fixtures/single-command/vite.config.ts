import { defineConfig } from "vite";
import { packageBin } from "../../../src/index.ts";

export default defineConfig({
  plugins: [
    packageBin({
      emptyOutDir: true,
      outDir: "dist/bin",
      input: { "hello-cli": "src/main.ts" },
    }),
  ],
});
