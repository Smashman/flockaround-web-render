import * as v from "valibot";

// The game's default special_pose_name (guidebook.pose.flying).
export const flyingPoseNameId = 4000828578;

// Birds that can perch on trunks peck (PerchPointType_Trunk's animation is PeckWood).
export const trunkPerchPointId = 2512811099;

/** The American Woodcock's bob (game's BirdIdleAnimationType.WoodcockDance). */
export const danceIdleAnimation = 1;

const xySchema = v.object({ X: v.number(), Y: v.number() });

const oneDimensionalOffsetsSchema = v.object({
  foot_offset: v.number(),
  head_offset: v.number(),
  center_offset: v.number(),
});

const twoDimensionalOffsetsSchema = v.object({
  foot_offset: xySchema,
  head_offset: xySchema,
  center_offset: xySchema,
});

export type WebRenderOneDimensionalOffsets = v.InferOutput<
  typeof oneDimensionalOffsetsSchema
>;
export type WebRenderTwoDimensionalOffsets = v.InferOutput<
  typeof twoDimensionalOffsetsSchema
>;

const zeroOneDimensionalOffsets: WebRenderOneDimensionalOffsets = {
  foot_offset: 0,
  head_offset: 0,
  center_offset: 0,
};
const zeroTwoDimensionalOffsets: WebRenderTwoDimensionalOffsets = {
  foot_offset: { X: 0, Y: 0 },
  head_offset: { X: 0, Y: 0 },
  center_offset: { X: 0, Y: 0 },
};

/**
 * The parts of a game bird config that the web render reads. Optional fields
 * default to the game's values, and any other fields in the config are ignored.
 * Birds with a soaring or pecking pose must include that pose's dimensions.
 */
export const webRenderBirdConfigSchema = v.pipe(
  v.object({
    visuals_config: v.object({
      head_position_in_side_pose: v.object({ x: v.number(), y: v.number() }),
      body_position_y: v.number(),
    }),
    dimensions: v.object({
      perched_front_back: oneDimensionalOffsetsSchema,
      perched_side: twoDimensionalOffsetsSchema,
      flying_side: twoDimensionalOffsetsSchema,
      soaring: v.optional(oneDimensionalOffsetsSchema),
      sideways: v.optional(twoDimensionalOffsetsSchema),
    }),
    special_pose_name: v.optional(v.object({ id: v.number() }), {
      id: flyingPoseNameId,
    }),
    flap_animation_speed: v.optional(v.number(), 10),
    visuals_scale_factor: v.optional(v.number(), 1),
    should_sink_when_flying: v.optional(v.boolean(), false),
    idle_animation: v.optional(v.number(), 0),
    move_head_when_tweeting: v.optional(v.boolean(), false),
    has_soaring_pose: v.optional(v.boolean(), false),
    supported_perch_points_weights: v.optional(
      v.array(v.object({ perch_point: v.number(), weight: v.number() })),
      [],
    ),
  }),
  v.forward(
    v.partialCheck(
      [["has_soaring_pose"], ["dimensions", "soaring"]],
      (config) =>
        !config.has_soaring_pose || config.dimensions.soaring !== undefined,
      "Required when has_soaring_pose is true",
    ),
    ["dimensions", "soaring"],
  ),
  v.forward(
    v.partialCheck(
      [["supported_perch_points_weights"], ["dimensions", "sideways"]],
      (config) =>
        !config.supported_perch_points_weights.some(
          ({ perch_point }) => perch_point === trunkPerchPointId,
        ) || config.dimensions.sideways !== undefined,
      "Required for birds that perch on trunks",
    ),
    ["dimensions", "sideways"],
  ),
  // Like the game, an unused pose missing from the config has all-zero offsets.
  v.transform((config) => ({
    ...config,
    dimensions: {
      ...config.dimensions,
      soaring: config.dimensions.soaring ?? zeroOneDimensionalOffsets,
      sideways: config.dimensions.sideways ?? zeroTwoDimensionalOffsets,
    },
  })),
);

export type WebRenderBirdConfig = v.InferOutput<
  typeof webRenderBirdConfigSchema
>;
