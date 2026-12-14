/**
 * Generates Module:Bird Renderer/data from the game's extracted assets.
 *
 * Usage: pnpm extract-config-data <assets folder> [output file]
 * The folder needs VERSION.json, and a Config folder with the BirdSpecies_*.json
 * configs and Locale_English.json.
 * The output defaults to data/config-data.lua.
 *
 * Birds are keyed by their full English name, as used by Template:Bird Renderer.
 * Each config is validated with the web render's schema, then cut down to the
 * fields the web render reads, leaving out any that match the schema defaults.
 */
import { deepStrictEqual } from "node:assert";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as v from "valibot";
import {
  flyingPoseNameId,
  trunkPerchPointId,
  webRenderBirdConfigSchema,
  type WebRenderBirdConfig,
} from "../src/configSchema.ts";
import type {
  BirdConfig,
  BirdConfigDimensionOffsets,
  BirdDimensionXY,
} from "../src/types.ts";

type MinimalConfig = v.InferInput<typeof webRenderBirdConfigSchema>;

const [assetsFolder, outputFile = "data/config-data.lua"] =
  process.argv.slice(2);

if (!assetsFolder) {
  console.error(
    "Usage: pnpm extract-config-data <assets folder> [output file]",
  );
  process.exit(1);
}

const configFolder = join(assetsFolder, "Config");
const { semver }: { semver: string } = JSON.parse(
  readFileSync(join(assetsFolder, "VERSION.json"), "utf8"),
);

const englishNames: Record<string, string> = JSON.parse(
  readFileSync(join(configFolder, "Locale_English.json"), "utf8"),
).ids_to_translations;

const genderPrefixes: Record<BirdConfig["sex"], string> = {
  0: "",
  1: "Male ",
  2: "Female ",
};

/** The English display name with its gender written out, e.g. "Snowy Owl ♂" becomes "Male Snowy Owl". */
const fullEnglishName = (config: BirdConfig) => {
  const displayName = englishNames[config.display_name.id];
  if (!displayName) {
    throw new Error(
      `No English name for display_name ${config.display_name.id}`,
    );
  }
  const nameWithoutSymbol = displayName.replace(/[♂♀]/g, "").trim();
  return `${genderPrefixes[config.sex]}${nameWithoutSymbol}`;
};

const withoutSizeOffset = <Offset extends number | BirdDimensionXY>({
  size_offset: _,
  ...offsets
}: BirdConfigDimensionOffsets<Offset>) => offsets;

/** The smallest config that parses to the same result as the full one. */
const minimalConfig = (config: BirdConfig): MinimalConfig => {
  const trunkPerchPoints = config.supported_perch_points_weights.filter(
    ({ perch_point }) => perch_point === trunkPerchPointId,
  );
  const canPeck = trunkPerchPoints.length > 0;

  return {
    visuals_config: config.visuals_config,
    dimensions: {
      perched_front_back: withoutSizeOffset(
        config.dimensions.perched_front_back,
      ),
      perched_side: withoutSizeOffset(config.dimensions.perched_side),
      flying_side: withoutSizeOffset(config.dimensions.flying_side),
      ...(config.has_soaring_pose && {
        soaring: withoutSizeOffset(config.dimensions.soaring),
      }),
      ...(canPeck && {
        sideways: withoutSizeOffset(config.dimensions.sideways),
      }),
    },
    ...(config.has_soaring_pose && { has_soaring_pose: true }),
    ...(canPeck && { supported_perch_points_weights: trunkPerchPoints }),
    ...(config.special_pose_name.id !== flyingPoseNameId && {
      special_pose_name: { id: config.special_pose_name.id },
    }),
    ...(config.flap_animation_speed !== 10 && {
      flap_animation_speed: config.flap_animation_speed,
    }),
    ...(config.visuals_scale_factor !== 1 && {
      visuals_scale_factor: config.visuals_scale_factor,
    }),
    ...(config.should_sink_when_flying && { should_sink_when_flying: true }),
    ...(config.idle_animation !== 0 && {
      idle_animation: config.idle_animation,
    }),
    ...(config.move_head_when_tweeting && { move_head_when_tweeting: true }),
  };
};

/** Drops the soaring and pecking offsets of birds that can't show those poses. */
const withoutUnusedPoses = (parsed: WebRenderBirdConfig) => {
  const { soaring, sideways, ...dimensions } = parsed.dimensions;
  const canPeck = parsed.supported_perch_points_weights.some(
    ({ perch_point }) => perch_point === trunkPerchPointId,
  );
  return {
    ...parsed,
    dimensions: {
      ...dimensions,
      ...(parsed.has_soaring_pose && { soaring }),
      ...(canPeck && { sideways }),
    },
    supported_perch_points_weights: canPeck,
  };
};

const luaIdentifier = /^[A-Za-z_][A-Za-z0-9_]*$/;
const luaKey = (key: string) =>
  luaIdentifier.test(key) ? key : `[${JSON.stringify(key)}]`;

const toLua = (value: unknown, indent = ""): string => {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value !== "object" || value === null) {
    throw new Error(`Can't write ${String(value)} as Lua`);
  }
  const innerIndent = `${indent}\t`;
  const entries = Array.isArray(value)
    ? value.map((item) => `${innerIndent}${toLua(item, innerIndent)},`)
    : Object.entries(value).map(
        ([key, item]) =>
          `${innerIndent}${luaKey(key)} = ${toLua(item, innerIndent)},`,
      );
  return `{\n${entries.join("\n")}\n${indent}}`;
};

const birds: Record<string, MinimalConfig> = {};
const configFileForName = new Map<string, string>();
const failures: string[] = [];

for (const fileName of readdirSync(configFolder).sort()) {
  if (!/^BirdSpecies_.+\.json$/.test(fileName)) {
    continue;
  }
  const config: BirdConfig = JSON.parse(
    readFileSync(join(configFolder, fileName), "utf8"),
  );

  const result = v.safeParse(webRenderBirdConfigSchema, config);
  if (!result.success) {
    failures.push(`${fileName}:\n${v.summarize(result.issues)}`);
    continue;
  }

  const name = fullEnglishName(config);
  const existingFile = configFileForName.get(name);
  if (existingFile) {
    throw new Error(`${existingFile} and ${fileName} are both named "${name}"`);
  }
  configFileForName.set(name, fileName);

  const minimal = minimalConfig(config);
  // The minimal config must render exactly like the full one.
  deepStrictEqual(
    withoutUnusedPoses(v.parse(webRenderBirdConfigSchema, minimal)),
    withoutUnusedPoses(result.output),
  );

  birds[name] = minimal;
}

if (failures.length > 0) {
  console.error(`Skipped ${failures.length} invalid config(s):\n`);
  console.error(failures.join("\n\n"));
}

const lua = `-- Generated by https://github.com/Smashman/flockaround-web-render/tree/main/scripts/extract-config-data.ts Regenerate rather than editing by hand.
-- Extracted on ${new Date().toISOString().slice(0, 10)} from version v${semver}
return ${toLua(birds)}
`;
writeFileSync(outputFile, lua);
console.log(`Wrote ${Object.keys(birds).length} birds to ${outputFile}`);
