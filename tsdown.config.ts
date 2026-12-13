import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["./src/main.ts"],
  platform: "browser",
  target: "es2017",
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
  css: {
    fileName: "main.css",
  },
  copy: ["src/common.css"],
});
