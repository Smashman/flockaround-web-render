import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["./src/main.ts"],
  platform: "browser",
  deps: {
    alwaysBundle: ["pixi.js", "valibot"],
    onlyBundle: false,
  },
  format: "iife",
  outputOptions: {
    entryFileNames: "main.js",
  },
  loader: {
    ".vert": "text",
    ".frag": "text",
  },
});
