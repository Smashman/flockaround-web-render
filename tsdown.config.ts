import { defineConfig, type Rolldown, type UserConfig } from "tsdown";
import { librariesBanner } from "./libraries-banner.ts";

const mainBanner = `/*!
 * Flock Around bird web render
 * Source: https://github.com/Smashman/flockaround-web-render
 *
 * Copyright (c) 2026 Ben Williams ([[User:Smashman]])
 * Licensed under GPL-3.0-or-later or CC BY-SA 4.0, at your option.
 * This doesn't cover code ported from Flock Around, such as the shiny shader.
 */`;

const main = {
  entry: ["./src/main.ts"],
  platform: "browser",
  target: "es2017",
  deps: {
    alwaysBundle: ["pixi.js", "valibot"],
    onlyBundle: false,
  },
  loader: {
    ".vert": "text",
    ".frag": "text",
  },
  css: {
    fileName: "main.css",
  },
} satisfies UserConfig;

/** A single script, as a plain page has no `require` to load the libraries with. */
const devMain = {
  ...main,
  format: "iife",
  outputOptions: {
    entryFileNames: "main.js",
  },
  copy: ["src/common.css"],
} satisfies UserConfig;

const devTools = {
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

const keepOnlyScript = (fileName: string): Rolldown.Plugin => ({
  name: "keep-only-script",
  generateBundle(_options, bundle) {
    for (const [name, output] of Object.entries(bundle)) {
      if (output.type === "chunk" && name !== fileName) {
        delete bundle[name];
      }
    }
  },
});

/**
 * The wiki gadget's scripts, split so that changes to our code don't change the libraries' file.
 * Minifying applies to a whole build, so each script comes from its own build of the same split.
 */
const gadgetScript = (fileName: "main.js" | "libraries.js", minify: boolean) =>
  ({
    ...main,
    format: "cjs",
    minify,
    outputOptions: {
      entryFileNames: "main.js",
      chunkFileNames: "[name].js",
      codeSplitting: {
        groups: [{ name: "libraries", test: /node_modules/ }],
      },
      // Both builds must agree on the names the libraries are exported under.
      minifyInternalExports: false,
    },
    plugins: [keepOnlyScript(fileName)],
  }) satisfies UserConfig;

export default defineConfig((options) =>
  options.watch
    ? [devMain, devTools]
    : [
        {
          ...gadgetScript("main.js", false),
          banner: { js: mainBanner },
          copy: ["src/common.css"],
        },
        {
          ...gadgetScript("libraries.js", true),
          banner: { js: librariesBanner },
        },
      ],
);
