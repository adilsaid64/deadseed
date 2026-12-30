import { defineConfig } from "vite";

/** Packs the match server into one file, which is all a MicroVM needs besides Node. */
export default defineConfig({
  build: {
    ssr: "src/aws/main.ts",
    target: "node22",
    rolldownOptions: { output: { entryFileNames: "main.mjs", codeSplitting: false } },
  },
  ssr: { noExternal: true },
});
