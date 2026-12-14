import {
  Container,
  GlProgram,
  ImageSource,
  Mesh,
  MeshGeometry,
  Rectangle,
  Shader,
  Texture,
} from "pixi.js";
import {
  danceIdleAnimation,
  flyingPoseNameId,
  trunkPerchPointId,
  type WebRenderBirdConfig,
  type WebRenderOneDimensionalOffsets,
  type WebRenderTwoDimensionalOffsets,
} from "./configSchema";
import { canvasDimension } from "./constants";
import defaultFragment from "./shader/default.frag";
import vertex from "./shader/default.vert";
import shinyFragment from "./shader/shiny.frag";
import { ShinySparkles } from "./sparkles";
import type { BirdDimensionXY } from "./types";

const birdPoseNames = [
  "front",
  "side",
  "moving",
  "back",
  "soar",
  "pecking",
] as const;
export type BirdPose = (typeof birdPoseNames)[number];

type MovingPoseLabel = "Flying" | "Running" | "Swimming";

const movingPoseLabels: Record<number, MovingPoseLabel> = {
  [flyingPoseNameId]: "Flying", // guidebook.pose.flying
  4172507664: "Running", // guidebook.pose.running
  3961394830: "Swimming", // guidebook.pose.swimming
};

/**
 * The game's sideways (pecking) pose tilts the body 45° so it stands upright on
 * the trunk, and tilts the head back so it stays level (game's BirdDirection.CalculatePose).
 */
const sidewaysBodyTilt = Math.PI / 4;

/** How far the game lowers a swimming bird into the water, as a fraction of its head's height (BirdVisuals.ApplyPoseAndAddTweenableModifiers). */
const swimmingSinkRatio = 0.9;

/** The game's woodcock dance moves the body this many px forward and down, and back again, while the head stays still (BirdVisuals.GenerateIdleAnimation). */
const danceDistance = 10;
/** The seconds each dance movement takes: twice the American Woodcock's stat_ground_move_speed. */
const danceDuration = 0.5;

/** How far through its movement the body is, from 0 at rest to 1 at its furthest, using the game's sine easing out and back. */
const danceProgress = (time: number) => {
  const half = danceDuration / 2;
  return time < half
    ? 1 - Math.cos(((time / half) * Math.PI) / 2)
    : 1 - Math.sin(((time / half - 1) * Math.PI) / 2);
};

/** The game shakes the Laughing Kookaburra's head up and down by this many px while it calls (BirdVisuals._Process). */
const laughDistance = 10;
/** The seconds between the game's random changes to the laugh's speed, which can also pause it. */
const laughChangeInterval = 0.15;

type Textures<Keys extends string> = {
  [K in Keys]: Texture;
};

const headFrameNames = ["side", "towards", "away", "soar"] as const;
type HeadFrame = (typeof headFrameNames)[number];

const bodyFrameNames = [
  "side",
  "move1",
  "move2",
  "towards",
  "away",
  "soar",
] as const;
type BodyFrame = (typeof bodyFrameNames)[number];

type PossibleHead = { frame: HeadFrame; flipped: boolean };

type Shaders = { default: Shader; shiny: Shader };

/** The game rates a photo's size as perfect when head to foot is 45% of the frame's height (game's BirdDescription.CalculateSizeRating). */
const perfectPhotoViewfinderDimension = canvasDimension * 0.45;

/** The least space kept between the bird's visible pixels and the canvas edge. */
const canvasPadding = 10;

/** The most a bird is enlarged to fill the canvas, as small birds' spritesheets look rough beyond it. */
const maxFillScale = 1.5;

const rotate = ({ x, y }: Position, angle: number): Position => ({
  x: x * Math.cos(angle) - y * Math.sin(angle),
  y: x * Math.sin(angle) + y * Math.cos(angle),
});

/** The edges of some visible pixels, relative to their frame's centre or container's origin. */
type Bounds = { left: number; top: number; right: number; bottom: number };

const boundsOf = (points: Position[]): Bounds => {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
};

/** Each frame's visible pixels, or the whole frame for any the browser won't let be read. */
const measureVisibleBounds = (
  image: HTMLImageElement,
  frameCount: number,
  frameWidth: number,
  frameHeight: number,
): Bounds[] => {
  const wholeFrame: Bounds = {
    left: -frameWidth / 2,
    top: -frameHeight / 2,
    right: frameWidth / 2,
    bottom: frameHeight / 2,
  };
  const width = frameWidth * frameCount;

  let alpha: Uint8ClampedArray;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = frameHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return Array.from({ length: frameCount }, () => wholeFrame);
    }
    context.drawImage(image, 0, 0);
    alpha = context.getImageData(0, 0, width, frameHeight).data;
  } catch {
    // A cross-origin image without CORS headers can't be read.
    return Array.from({ length: frameCount }, () => wholeFrame);
  }

  const found = Array.from({ length: frameCount }, () => ({
    left: Infinity,
    top: Infinity,
    right: -Infinity,
    bottom: -Infinity,
  }));
  for (let y = 0; y < frameHeight; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[(y * width + x) * 4 + 3] === 0) {
        continue;
      }
      const frame = found[Math.floor(x / frameWidth)];
      const frameX = x % frameWidth;
      frame.left = Math.min(frame.left, frameX);
      frame.right = Math.max(frame.right, frameX + 1);
      frame.top = Math.min(frame.top, y);
      frame.bottom = Math.max(frame.bottom, y + 1);
    }
  }

  return found.map((frame) =>
    frame.left === Infinity
      ? wholeFrame
      : {
          left: frame.left - frameWidth / 2,
          top: frame.top - frameHeight / 2,
          right: frame.right - frameWidth / 2,
          bottom: frame.bottom - frameHeight / 2,
        },
  );
};

interface Offsets<Dimension extends Position | number = Position> {
  head: Dimension;
  foot: Dimension;
  centre: Dimension;
}

type OneDimensionalOffsets = Offsets<number>;
type TwoDimensionalOffsets = Offsets<Position>;

type Position = { x: number; y: number };
export type BirdDirection = "left" | "right";
/** Where the head faces as the reader sees it. */
export type HeadDirection = "left" | "towards" | "right" | "away";

interface BirdConstructorParams {
  config: WebRenderBirdConfig;
  headSheetElement: HTMLImageElement;
  bodySheetElement: HTMLImageElement;
  sparkleImage: HTMLImageElement;
}

const defaultValues: {
  pose: BirdPose;
  headFrame: HeadFrame;
  bodyFrame: BodyFrame;
  movingPoseLabel: MovingPoseLabel;
} = {
  pose: "moving",
  headFrame: "side",
  bodyFrame: "side",
  movingPoseLabel: "Flying",
};

const defaultPosition: Position = { x: 0, y: 0 };

// Shared by every Shader; each Shader supplies its own texture and uniforms.
const defaultGlProgram = GlProgram.from({
  vertex,
  fragment: defaultFragment,
});
const shinyGlProgram = GlProgram.from({ vertex, fragment: shinyFragment });

export class Bird {
  private _pose: BirdPose = defaultValues.pose;

  get pose() {
    return this._pose;
  }

  private position: Position = defaultPosition;
  private scale: number = 1;
  private bodyTilt: number = 0;

  private _birdDirection: BirdDirection = "left";

  get birdDirection() {
    return this._birdDirection;
  }

  /** Undefined when the pose's head has no matching direction, as when soaring. */
  private _headDirection: HeadDirection | undefined;

  get headDirection() {
    return this._headDirection;
  }

  /** Like the game, only side-on bodies are mirrored; front, back and soaring bodies never are (BirdVisuals.SetPose). */
  get canChangeDirection() {
    return (
      this.pose === "side" || this.pose === "moving" || this.pose === "pecking"
    );
  }

  private get isMirrored() {
    return this.canChangeDirection && this.birdDirection === "right";
  }

  /** Like the game, flying birds face where they're going and soaring birds only show the above head. */
  get canTurnHead() {
    return this.pose !== "moving" && this.pose !== "soar";
  }

  /**
   * The heads the game's one-way turn can reach: up to 90° (BirdDirection.FromRandom), or 180° when pecking (BirdActionPeck).
   * A side-on body near the edge of its 41.4° pose band reaches the opposite side, so both side poses allow left and right.
   */
  private get reachableHeadDirections(): HeadDirection[] {
    switch (this.pose) {
      case "front":
        return ["towards", "left"];
      case "back":
        return ["away", "right"];
      case "side":
      case "pecking":
        return this.birdDirection === "left"
          ? ["left", "away", "right"]
          : ["right", "towards", "left"];
      default:
        return [];
    }
  }

  /** Whether the head can be turned to face this way in the current pose. */
  canFaceHead(headDirection: HeadDirection) {
    return this.reachableHeadDirections.includes(headDirection);
  }

  private headFrame: HeadFrame = defaultValues.headFrame;
  private bodyFrame: BodyFrame = defaultValues.bodyFrame;

  get poseOptions(): BirdPose[] {
    return [
      "front",
      "side",
      "moving",
      "back",
      ...(this.hasSoaringPose ? (["soar"] as const) : []),
      ...(this.hasPeckingPose ? (["pecking"] as const) : []),
    ];
  }
  movingPoseLabel = defaultValues.movingPoseLabel;

  readonly movementAnimationSpeed: number = 10;
  private movementTimer: number = 0;

  readonly hasSoaringPose: boolean = false;
  readonly hasPeckingPose: boolean = false;

  readonly hasDance: boolean = false;
  private dancing: boolean = false;
  private danceTimer: number = 0;

  readonly hasLaugh: boolean = false;
  private laughing: boolean = false;
  private laughPaused: boolean = false;
  /** In radians a second. */
  private laughSpeed: number = 0;
  private laughAngle: number = 0;
  private laughChangeTimer: number = 0;
  /** How far the laugh has moved the head, from -1 to 1. */
  private laughProgress: number = 0;

  readonly headFrameCount: number = 3;
  readonly bodyFrameCount: number = 5;

  /** Positioned and scaled to frame the bird. Holds the sparkles, which don't mirror or tilt, behind the bird itself. */
  readonly container: Container;
  /** Mirrored and tilted with the bird. */
  private readonly birdContainer: Container;
  private readonly sparkles: ShinySparkles;

  readonly config: WebRenderBirdConfig;
  private perfectPhoto: boolean = false;

  private readonly headTextures: Textures<HeadFrame>;
  private readonly bodyTextures: Textures<BodyFrame>;

  private readonly headVisibleBounds: Record<HeadFrame, Bounds>;
  private readonly bodyVisibleBounds: Record<BodyFrame, Bounds>;

  readonly headFrameWidth: number;
  readonly headFrameHeight: number;

  readonly bodyFrameWidth: number;
  readonly bodyFrameHeight: number;

  private readonly headGeometry: MeshGeometry;
  private readonly bodyGeometry: MeshGeometry;

  private readonly headShaders: Shaders;
  private readonly bodyShaders: Shaders;

  private readonly headMesh: Mesh<MeshGeometry, Shader>;
  private readonly bodyMesh: Mesh<MeshGeometry, Shader>;

  readonly headOffset: Position;
  readonly bodyOffset: number;

  private readonly frontBackOffsets: OneDimensionalOffsets;
  private readonly soarOffsets: OneDimensionalOffsets;
  private readonly sideOffsets: TwoDimensionalOffsets;
  private readonly movingOffsets: TwoDimensionalOffsets;
  private readonly peckingOffsets: TwoDimensionalOffsets;

  constructor({
    config,
    headSheetElement,
    bodySheetElement,
    sparkleImage,
  }: BirdConstructorParams) {
    this.config = config;

    this.movingPoseLabel =
      movingPoseLabels[config.special_pose_name.id] ??
      defaultValues.movingPoseLabel;

    this.movementAnimationSpeed = config.flap_animation_speed;
    this.hasSoaringPose = config.has_soaring_pose;
    this.hasPeckingPose = config.supported_perch_points_weights.some(
      ({ perch_point }) => perch_point === trunkPerchPointId,
    );

    this.hasDance = config.idle_animation === danceIdleAnimation;
    this.dancing = this.hasDance;
    this.hasLaugh = config.move_head_when_tweeting;

    if (this.hasSoaringPose) {
      this.headFrameCount = 4;
      this.bodyFrameCount = 6;
    }

    this.headOffset = {
      x: config.visuals_config.head_position_in_side_pose.x * 100,
      y: config.visuals_config.head_position_in_side_pose.y * -100,
    };
    this.bodyOffset = config.visuals_config.body_position_y * -100;

    this.frontBackOffsets = Bird.oneDimensionalConfigOffsetsToLocal(
      config.dimensions.perched_front_back,
    );
    this.soarOffsets = Bird.oneDimensionalConfigOffsetsToLocal(
      config.dimensions.soaring,
    );
    this.sideOffsets = Bird.twoDimensionalConfigOffsetsToLocal(
      config.dimensions.perched_side,
    );
    this.movingOffsets = Bird.twoDimensionalConfigOffsetsToLocal(
      config.dimensions.flying_side,
    );
    this.peckingOffsets = Bird.twoDimensionalConfigOffsetsToLocal(
      config.dimensions.sideways,
    );

    this.container = new Container();
    this.birdContainer = new Container();
    this.sparkles = new ShinySparkles(
      sparkleImage,
      config.visuals_scale_factor,
    );

    const {
      textures: headTextures,
      visibleBounds: headVisibleBounds,
      width: headFrameWidth,
      height: headFrameHeight,
    } = this.createTextures(
      headSheetElement,
      headFrameNames,
      this.headFrameCount,
    );
    this.headTextures = headTextures;
    this.headVisibleBounds = headVisibleBounds;
    this.headFrameWidth = headFrameWidth;
    this.headFrameHeight = headFrameHeight;

    const {
      textures: bodyTextures,
      visibleBounds: bodyVisibleBounds,
      width: bodyFrameWidth,
      height: bodyFrameHeight,
    } = this.createTextures(
      bodySheetElement,
      bodyFrameNames,
      this.bodyFrameCount,
    );
    this.bodyTextures = bodyTextures;
    this.bodyVisibleBounds = bodyVisibleBounds;
    this.bodyFrameWidth = bodyFrameWidth;
    this.bodyFrameHeight = bodyFrameHeight;

    this.headGeometry = this.createGeometry(
      this.headFrameWidth,
      this.headFrameHeight,
      this.headTextures[this.headFrame],
    );
    this.bodyGeometry = this.createGeometry(
      this.bodyFrameWidth,
      this.bodyFrameHeight,
      this.bodyTextures[this.bodyFrame],
    );

    this.headShaders = this.createShaders(this.headTextures[this.headFrame]);
    this.bodyShaders = this.createShaders(this.bodyTextures[this.bodyFrame]);

    this.headMesh = this.createMesh({
      geometry: this.headGeometry,
      shader: this.headShaders.default,
      frameWidth: this.headFrameWidth,
      frameHeight: this.headFrameHeight,
    });
    this.bodyMesh = this.createMesh({
      geometry: this.bodyGeometry,
      shader: this.bodyShaders.default,
      frameWidth: this.bodyFrameWidth,
      frameHeight: this.bodyFrameHeight,
    });

    this.headMesh.x = this.headOffset.x;
    this.headMesh.y = this.headOffset.y;

    this.bodyMesh.y = this.bodyOffset;

    this.birdContainer.addChild(this.headMesh, this.bodyMesh);
    this.container.addChild(this.sparkles.container, this.birdContainer);

    this.setPose(defaultValues.pose);
  }

  private createTextures<FrameName extends HeadFrame | BodyFrame>(
    sheetElement: HTMLImageElement,
    frameNames: readonly FrameName[],
    frameCount: number,
  ) {
    const sheetImage = new ImageSource({ resource: sheetElement });
    const frameWidth = Math.floor(sheetImage.width / frameCount);
    const frameHeight = sheetImage.height;
    const sheetVisibleBounds = measureVisibleBounds(
      sheetElement,
      frameCount,
      frameWidth,
      frameHeight,
    );

    const towardsIndex = frameNames.indexOf("towards" as FrameName);

    const visibleBounds = {} as Record<FrameName, Bounds>;
    const textures = frameNames.reduce((accumulator, frameName, index) => {
      // Like the game, frames missing from the sheet fall back to "towards".
      const frameIndex = index < frameCount ? index : towardsIndex;
      visibleBounds[frameName] = sheetVisibleBounds[frameIndex];
      return {
        ...accumulator,
        [frameName]: new Texture({
          source: sheetImage.source,
          frame: new Rectangle(
            frameWidth * frameIndex,
            0,
            frameWidth,
            frameHeight,
          ),
        }),
      };
    }, {} as Textures<FrameName>);

    return { textures, visibleBounds, width: frameWidth, height: frameHeight };
  }

  private directionalValue(value: number) {
    if (this.isMirrored) {
      return value * -1;
    }
    return value;
  }

  private setScale(scale: number) {
    this.scale = scale;
    this.birdContainer.scale.x = this.directionalValue(1);
  }

  private setPosition(position: Partial<Position>) {
    this.position = {
      ...defaultPosition,
      ...position,
    };
  }

  private setTilt(tilt: number) {
    this.bodyTilt = tilt;
    this.birdContainer.rotation = this.directionalValue(this.bodyTilt);
    this.headMesh.rotation = -this.bodyTilt;
  }

  private createGeometry(
    frameWidth: number,
    frameHeight: number,
    frameTexture: Texture,
  ) {
    return new MeshGeometry({
      positions: new Float32Array([
        0,
        0, // x, y
        frameWidth,
        0, // x, y
        frameWidth,
        frameHeight, // x, y,
        0,
        frameHeight, // x, y,
      ]),
      uvs: new Float32Array(Object.values(frameTexture.uvs)),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
  }

  private createShaders(frameTexture: Texture) {
    return {
      default: new Shader({
        glProgram: defaultGlProgram,
        resources: {
          uTexture: frameTexture.source,
        },
      }),
      shiny: new Shader({
        glProgram: shinyGlProgram,
        resources: {
          uTexture: frameTexture.source,
          timeUniforms: {
            uTime: { value: 0.0, type: "f32" },
          },
        },
      }),
    };
  }

  private createMesh({
    geometry,
    shader,
    frameWidth,
    frameHeight,
  }: {
    geometry: MeshGeometry;
    shader: Shader;
    frameWidth: number;
    frameHeight: number;
  }) {
    return new Mesh({
      geometry,
      shader,
      pivot: { x: frameWidth / 2, y: frameHeight / 2 },
    });
  }

  private setHeadBehind() {
    this.bodyMesh.zIndex = 1;
    this.headMesh.zIndex = 0;
  }
  private setBodyBehind() {
    this.bodyMesh.zIndex = 0;
    this.headMesh.zIndex = 1;
  }

  private setHeadFrame(frame: HeadFrame) {
    // Like the game, the head goes behind when either the head or the body faces away.
    if (frame === "away" || this.pose === "back") {
      this.setHeadBehind();
    } else {
      this.setBodyBehind();
    }
    this.headGeometry.uvs = new Float32Array(
      Object.values(this.headTextures[frame].uvs),
    );
    this.headFrame = frame;
  }

  private setBodyFrame(frame: BodyFrame) {
    this.bodyGeometry.uvs = new Float32Array(
      Object.values(this.bodyTextures[frame].uvs),
    );
    this.bodyFrame = frame;
  }

  private calculateOneDimensionScalePosition(offsets: OneDimensionalOffsets) {
    const newScale =
      1 /
      ((this.headRestingY * -1 + offsets.head - offsets.foot) /
        perfectPhotoViewfinderDimension);
    return {
      scale: newScale,
      yPosition: (offsets.foot + offsets.centre) * newScale,
    };
  }

  private calculateTwoDimensionScalePosition(
    offsets: TwoDimensionalOffsets,
    tilt = 0,
  ) {
    const oppositeLength = this.headOffset.y + offsets.head.y - offsets.foot.y;
    // The game mirrors the foot's X offset relative to the head's, so adding foot.x
    const adjacentLength = this.headOffset.x + offsets.head.x + offsets.foot.x;

    const hypotenuseLength = Math.sqrt(
      Math.pow(adjacentLength, 2) + Math.pow(oppositeLength, 2),
    );

    const newScale = perfectPhotoViewfinderDimension / hypotenuseLength;

    const midPointOfHypotenuse = {
      x: this.headOffset.x + offsets.head.x - adjacentLength / 2,
      y: offsets.foot.y + oppositeLength / 2,
    };

    const centre = {
      x: midPointOfHypotenuse.x + offsets.centre.x,
      y: midPointOfHypotenuse.y + offsets.centre.y,
    };

    // The locators tilt with the body, so the frame centre does too.
    const rotatedCentre = {
      x: centre.x * Math.cos(tilt) - centre.y * Math.sin(tilt),
      y: centre.x * Math.sin(tilt) + centre.y * Math.cos(tilt),
    };

    const newPosition = {
      x: -rotatedCentre.x * newScale,
      y: -rotatedCentre.y * newScale - perfectPhotoViewfinderDimension / 2,
    };

    return {
      scale: newScale,
      position: newPosition,
    };
  }

  private poseSetters: { [K in BirdPose]: () => void } = {
    side: () => {
      this.setHeadFrame("side");
      this.setBodyFrame("side");

      const { scale, position } = this.calculateTwoDimensionScalePosition(
        this.sideOffsets,
      );

      this.setScale(scale);
      this.setPosition(position);
    },
    front: () => {
      this.setHeadFrame("towards");
      this.setBodyFrame("towards");

      const { scale, yPosition } = this.calculateOneDimensionScalePosition(
        this.frontBackOffsets,
      );

      this.setScale(scale);
      this.setPosition({ y: yPosition });
    },
    back: () => {
      this.setHeadFrame("away");
      this.setBodyFrame("away");

      const { scale, yPosition } = this.calculateOneDimensionScalePosition(
        this.frontBackOffsets,
      );

      this.setScale(scale);
      this.setPosition({ y: yPosition });
    },
    moving: () => {
      this.setHeadFrame("side");
      this.setBodyFrame("move1");

      const { scale, position } = this.calculateTwoDimensionScalePosition(
        this.movingOffsets,
      );

      this.setScale(scale);
      this.setPosition(position);
    },
    soar: () => {
      this.setHeadFrame("soar");
      this.setBodyFrame("soar");

      const { scale, yPosition } = this.calculateOneDimensionScalePosition(
        this.soarOffsets,
      );

      this.setScale(scale);
      this.setPosition({ y: yPosition });
    },
    pecking: () => {
      this.setHeadFrame("side");
      this.setBodyFrame("side");

      this.setTilt(sidewaysBodyTilt);

      const { scale, position } = this.calculateTwoDimensionScalePosition(
        this.peckingOffsets,
        sidewaysBodyTilt,
      );

      this.setScale(scale);
      this.setPosition(position);
    },
  };

  setPose(pose: BirdPose) {
    this._pose = pose;
    this._headDirection = this.poseHeadDirection();
    this.applyPose();
  }

  /** The way the pose's own head faces, which a pose change resets to. */
  private poseHeadDirection(): HeadDirection | undefined {
    switch (this.pose) {
      case "front":
        return "towards";
      case "back":
        return "away";
      case "soar":
        return undefined;
      default:
        return this.birdDirection;
    }
  }

  private applyPose() {
    const pose = this.pose;
    if (pose === "side" || pose === "moving" || pose === "pecking") {
      this.headMesh.x = this.headOffset.x;
    } else {
      this.headMesh.x = 0;
    }

    this.placeHead();
    this.placeBody();

    this.sparkles.placeEmitter({
      birdLiesFlat: pose === "soar",
      birdLoweredBy:
        pose === "moving" && this.config.should_sink_when_flying
          ? -this.headOffset.y * swimmingSinkRatio
          : 0,
    });

    this.setTilt(0);
    this.poseSetters[pose]();
    this.applyHeadDirection();
    this.frameBird();
  }

  /** Like the game's Above pose, soaring moves the body to the origin and the head with it (BirdVisuals.SetPose). */
  private get headRestingY() {
    return this.pose === "soar"
      ? this.headOffset.y - this.bodyOffset
      : this.headOffset.y;
  }

  private placeHead() {
    const progress = this.canLaugh ? this.laughProgress : 0;
    this.headMesh.y = this.headRestingY + progress * laughDistance;
  }

  /** Shakes the head at a speed that keeps changing, or settles it when the bird pauses or stops laughing. */
  private updateLaugh(deltaSeconds: number) {
    this.laughChangeTimer += deltaSeconds;
    if (this.laughChangeTimer > laughChangeInterval) {
      this.laughChangeTimer = 0;
      this.laughSpeed = 30 + Math.floor(Math.random() * 10) * 2;
      this.laughPaused = Math.random() < 0.25;
    }

    if (this.laughing && !this.laughPaused) {
      this.laughAngle += deltaSeconds * this.laughSpeed;
      this.laughProgress = -Math.sin(this.laughAngle);
    } else {
      this.laughAngle = 0;
      // The game halves it every frame, which is taken as 60 a second here.
      this.laughProgress *= 0.5 ** (deltaSeconds * 60);
    }
    this.placeHead();
  }

  private get isStanding() {
    return (
      this.pose === "front" || this.pose === "side" || this.pose === "back"
    );
  }

  /** Like the game, birds only dance when standing. */
  get canDance() {
    return this.hasDance && this.isStanding;
  }

  /** The game can carry a laugh on into flight, but birds never choose to start one there. */
  get canLaugh() {
    return this.hasLaugh && this.isStanding;
  }

  /** Where the body goes in the pose, given how far through its dance movement it is. */
  private bodyPosition(progress: number): Position {
    const restingY = this.pose === "soar" ? 0 : this.bodyOffset;
    const distance = progress * danceDistance;
    switch (this.pose) {
      case "side":
        return { x: -distance, y: restingY + distance };
      case "front":
      case "back":
        return { x: 0, y: restingY + distance };
      default:
        return { x: 0, y: restingY };
    }
  }

  private placeBody() {
    const { x, y } = this.bodyPosition(
      this.dancing ? danceProgress(this.danceTimer) : 0,
    );
    this.bodyMesh.position.set(x, y);
  }

  /** Places the bird by its pose and direction alone, so turning its head never moves it. */
  private frameBird() {
    if (this.perfectPhoto) {
      this.framePerfectPhoto();
    } else {
      this.fillCanvas();
    }
  }

  /** Centres the bird with the pose's own head, and scales it until any head the pose can show reaches the padding, or it's at its largest. */
  private fillCanvas() {
    const [ownHead] = this.possibleHeads;
    const { left, top, right, bottom } = boundsOf(
      this.visibleCorners([ownHead]),
    );
    const centre = { x: (left + right) / 2, y: (top + bottom) / 2 };

    const furthest = Math.max(
      ...this.visibleCorners().map(({ x, y }) =>
        Math.max(Math.abs(x - centre.x), Math.abs(y - centre.y)),
      ),
    );
    const scale = Math.min(
      maxFillScale,
      (canvasDimension / 2 - canvasPadding) / furthest,
    );

    this.container.scale.set(scale);
    this.container.position.set(-centre.x * scale, -centre.y * scale);
  }

  /**
   * The game's framing can bring parts of the bird, such as a long bill or spread wings, to or past the canvas edge.
   * Those birds are shrunk towards the canvas centre until every visible pixel is at least the padding inside it.
   */
  private framePerfectPhoto() {
    // Poses position the bird from the viewfinder's bottom edge, half a viewfinder below the canvas centre the container sits on.
    const position = {
      x: this.directionalValue(this.position.x),
      y: this.position.y + perfectPhotoViewfinderDimension / 2,
    };

    const furthest = Math.max(
      ...this.visibleCorners().map((corner) =>
        Math.max(
          Math.abs(position.x + corner.x * this.scale),
          Math.abs(position.y + corner.y * this.scale),
        ),
      ),
    );
    const fit = Math.min(1, (canvasDimension / 2 - canvasPadding) / furthest);

    this.container.scale.set(this.scale * fit);
    this.container.position.set(position.x * fit, position.y * fit);
  }

  /** Every head the pose can show facing either way, before the bird itself is mirrored. The pose's own head is first. */
  private get possibleHeads(): PossibleHead[] {
    const side = { frame: "side", flipped: false } as const;
    const flippedSide = { frame: "side", flipped: true } as const;
    const towards = { frame: "towards", flipped: false } as const;
    const away = { frame: "away", flipped: false } as const;

    switch (this.pose) {
      case "front":
        return [towards, side];
      case "back":
        return [away, flippedSide];
      case "side":
      case "pecking":
        return [side, flippedSide, towards, away];
      case "moving":
        return [side];
      case "soar":
        return [{ frame: "soar", flipped: false }];
    }
  }

  /** The corners of the visible pixels of the body and the heads, in the container's space. */
  private visibleCorners(
    heads: PossibleHead[] = this.possibleHeads,
  ): Position[] {
    // Both flapping frames count, so the bird doesn't change size as it flaps.
    const bodyFrames: BodyFrame[] =
      this.pose === "moving" ? ["move1", "move2"] : [this.bodyFrame];
    // So do the whole dance and laugh, even when they're switched off.
    const bodyPositions = (this.hasDance ? [0, 1] : [0]).map((progress) =>
      this.bodyPosition(progress),
    );
    const headYs = (this.canLaugh ? [-1, 1] : [0]).map(
      (progress) => this.headRestingY + progress * laughDistance,
    );
    const parts = [
      ...heads.flatMap(({ frame, flipped }) =>
        headYs.map((y) => ({
          position: { x: this.headMesh.x, y },
          rotation: this.headMesh.rotation,
          bounds: this.headVisibleBounds[frame],
          scaleX: flipped ? -1 : 1,
        })),
      ),
      ...bodyFrames.flatMap((frame) =>
        bodyPositions.map((position) => ({
          position,
          rotation: 0,
          bounds: this.bodyVisibleBounds[frame],
          scaleX: 1,
        })),
      ),
    ];
    const bird = this.birdContainer;

    return parts.flatMap(({ position, rotation, bounds, scaleX }) =>
      [
        { x: bounds.left, y: bounds.top },
        { x: bounds.right, y: bounds.top },
        { x: bounds.right, y: bounds.bottom },
        { x: bounds.left, y: bounds.bottom },
      ].map((corner) => {
        const inMesh = rotate({ x: corner.x * scaleX, y: corner.y }, rotation);
        return rotate(
          {
            x: (inMesh.x + position.x) * bird.scale.x,
            y: (inMesh.y + position.y) * bird.scale.y,
          },
          bird.rotation,
        );
      }),
    );
  }

  /** Frames the bird as the game rates a perfect photo, rather than filling the canvas. */
  setPerfectPhoto(perfectPhoto: boolean) {
    this.perfectPhoto = perfectPhoto;
    this.frameBird();
  }

  setShiny(shiny = true) {
    if (shiny) {
      this.headMesh.shader = this.headShaders.shiny;
      this.bodyMesh.shader = this.bodyShaders.shiny;
    } else {
      this.headMesh.shader = this.headShaders.default;
      this.bodyMesh.shader = this.bodyShaders.default;
    }
    this.sparkles.emitting = shiny;
  }

  setDancing(dancing: boolean) {
    this.dancing = dancing;
    this.danceTimer = 0;
    this.placeBody();
  }

  setLaughing(laughing: boolean) {
    this.laughing = laughing;
  }

  setBirdDirection(birdDirection: BirdDirection) {
    if (birdDirection !== this._birdDirection) {
      // Keeps the head's turn from the body, as the game's one-way turn reaches mirrored heads in the other direction.
      if (this.headDirection === "left") {
        this._headDirection = "right";
      } else if (this.headDirection === "right") {
        this._headDirection = "left";
      } else if (this.headDirection === "away") {
        this._headDirection = "towards";
      } else if (this.headDirection === "towards") {
        this._headDirection = "away";
      }
    }
    this._birdDirection = birdDirection;
    // Facing the other way changes which heads the game can reach.
    if (this.headDirection && !this.canFaceHead(this.headDirection)) {
      this._headDirection = this.poseHeadDirection();
    }
    this.setTilt(this.bodyTilt);
    this.setScale(this.scale);
    this.setPosition(this.position);
    this.applyHeadDirection();
    this.frameBird();
  }

  setHeadDirection(headDirection: HeadDirection) {
    this._headDirection = headDirection;
    this.applyPose();
  }

  /** Swaps the head frame without moving the head, which the game places by body direction alone (BirdVisuals.SetPose). */
  private applyHeadDirection() {
    this.headMesh.scale.x = 1;
    if (!this.headDirection || !this.canTurnHead) {
      return;
    }

    if (this.headDirection === "towards") {
      this.setHeadFrame("towards");
    } else if (this.headDirection === "away") {
      this.setHeadFrame("away");
    } else {
      this.setHeadFrame("side");
      // The side head faces left, inside a container mirrored when the bird faces right.
      const facesRight = this.headDirection === "right";
      if (facesRight !== this.isMirrored) {
        this.headMesh.scale.x = -1;
      }
    }
  }

  updateTime(deltaMS: number) {
    const timeDelta = deltaMS / 1000;

    // 10 cycles of the shiny stripe pattern (0.06 / 0.1 = 0.6s in shiny.frag), so wrapping is seamless.
    const shinyTimeWrap = 6;

    const headTime = this.headShaders.shiny.resources.timeUniforms.uniforms;
    const bodyTime = this.bodyShaders.shiny.resources.timeUniforms.uniforms;
    headTime.uTime = (headTime.uTime + timeDelta) % shinyTimeWrap;
    bodyTime.uTime = (bodyTime.uTime + timeDelta) % shinyTimeWrap;

    this.sparkles.update(timeDelta);

    if (this.dancing) {
      this.danceTimer = (this.danceTimer + timeDelta) % danceDuration;
      this.placeBody();
    }

    if (this.hasLaugh) {
      this.updateLaugh(timeDelta);
    }

    this.movementTimer += deltaMS * this.movementAnimationSpeed;

    if (this.movementTimer >= 1000) {
      this.movementTimer %= 1000;
      if (this.pose === "moving") {
        if (this.bodyFrame === "move1") {
          this.setBodyFrame("move2");
        } else {
          this.setBodyFrame("move1");
        }
      }
    }
  }

  static oneDimensionalConfigOffsetsToLocal(
    configOffsets: WebRenderOneDimensionalOffsets,
  ): OneDimensionalOffsets {
    return {
      head: configOffsets.head_offset * 100,
      foot: configOffsets.foot_offset * 100,
      centre: configOffsets.center_offset * 100,
    };
  }
  static configPositionToLocal(position: BirdDimensionXY): Position {
    return {
      x: position.X * 100,
      y: position.Y * -100,
    };
  }
  static twoDimensionalConfigOffsetsToLocal(
    configOffsets: WebRenderTwoDimensionalOffsets,
  ): TwoDimensionalOffsets {
    return {
      head: Bird.configPositionToLocal(configOffsets.head_offset),
      foot: Bird.configPositionToLocal(configOffsets.foot_offset),
      centre: Bird.configPositionToLocal(configOffsets.center_offset),
    };
  }
}
