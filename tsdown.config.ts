import { defineConfig, type UserConfig } from "tsdown";

export default defineConfig((options) => {
  const mainArtifact = {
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
  } satisfies UserConfig;
  const devArtifact = {
    entry: ["./src/dev/dev.ts"],
    platform: "browser",
    format: "iife",
    outputOptions: {
      entryFileNames: "dev/dev.js",
    },
    css: {
      fileName: "dev/dev.css",
    },
  } satisfies UserConfig;
  return options.watch ? [mainArtifact, devArtifact] : [mainArtifact];
});
