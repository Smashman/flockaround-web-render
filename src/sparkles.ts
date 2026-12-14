import { Container, Sprite, Texture } from "pixi.js";

/** Game units on the Bird node to web container px: bird sprites are 0.01 units a pixel, under a 0.15-scale billboard. */
const pxPerUnit = 100 / 0.15;

/** The ShinySparkles GPUParticles3D settings from the game's Scenes/Bird.tscn, in game units and seconds. */
const settings = {
  amount: 50,
  lifetime: 0.5,
  randomness: 0.5,
  emitterHeight: 0.1287249,
  emissionRadius: 0.2,
  velocityMin: 0.1,
  velocityMax: 0.3,
  scaleMin: 0.1,
  scaleMax: 0.2,
};

/** Size multiplier over a particle's life, as [life fraction, multiplier] points. */
const scaleCurve: [number, number][] = [
  [0, 0.23990077],
  [0.49427482, 0.18922752],
  [1, 0],
];

/** Tint over a particle's life, white fading to gold. */
const colourRamp: [number, [number, number, number]][] = [
  [0, [1, 1, 1]],
  [0.57828283, [1, 0.6928333, 0.029999971]],
];

const piecewiseLinear = (points: [number, number][], t: number) => {
  const nextIndex = points.findIndex(([offset]) => offset >= t);
  if (nextIndex <= 0) {
    return points[nextIndex === 0 ? 0 : points.length - 1][1];
  }
  const [startOffset, start] = points[nextIndex - 1];
  const [endOffset, end] = points[nextIndex];
  return (
    start + ((end - start) * (t - startOffset)) / (endOffset - startOffset)
  );
};

const rampTint = (t: number) => {
  const [red, green, blue] = [0, 1, 2].map((channel) =>
    piecewiseLinear(
      colourRamp.map(([offset, colour]) => [offset, colour[channel]]),
      t,
    ),
  );
  return (
    (Math.round(red * 255) << 16) |
    (Math.round(green * 255) << 8) |
    Math.round(blue * 255)
  );
};

const randomBetween = (min: number, max: number) =>
  min + Math.random() * (max - min);

/** A random point inside a unit sphere, picked like Godot's sphere emitter: a random surface point moved a random fraction of the way out from the centre, so points cluster towards the middle. */
const randomInSphere = () => {
  const distance = Math.random();
  return randomDirection().map((value) => value * distance);
};

/** A uniformly random direction. */
const randomDirection = () => {
  const z = randomBetween(-1, 1);
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(1 - z * z);
  return [radius * Math.cos(angle), radius * Math.sin(angle), z];
};

/** The time until a particle slot emits again, jittered like Godot's emission randomness. */
const emissionPeriod = () =>
  settings.lifetime * (1 + settings.randomness * (Math.random() - 0.5));

interface Particle {
  sprite: Sprite;
  position: number[];
  velocity: number[];
  size: number;
  age: number;
  spawnTimer: number;
}

/** The game's shiny sparkles. They're always drawn behind the bird, as the game gives the bird's sprites a higher render priority (BirdVisuals.cs). */
export class ShinySparkles {
  readonly container = new Container();

  private readonly particles: Particle[];
  private readonly textureSize: number;
  private readonly visualsScaleFactor: number;
  private _emitting = false;

  constructor(image: HTMLImageElement, visualsScaleFactor: number) {
    this.visualsScaleFactor = visualsScaleFactor;
    // The game scales the bird but not its sparkles, so they're smaller next to a scaled-up bird.
    this.container.scale.set(1 / visualsScaleFactor);
    const texture = Texture.from(image);
    this.textureSize = texture.width;

    this.particles = Array.from({ length: settings.amount }, () => {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.blendMode = "add";
      sprite.visible = false;
      this.container.addChild(sprite);
      return {
        sprite,
        position: [0, 0, 0],
        velocity: [0, 0, 0],
        size: 0,
        age: settings.lifetime,
        spawnTimer: 0,
      };
    });
  }

  /**
   * Places the emitter for a pose. The game keeps it at a fixed height above the bird's origin, whatever the bird's visuals do.
   * A bird lying flat is seen from below, which hides that height. A bird lowered by some px leaves the emitter that much higher.
   */
  placeEmitter({
    birdLiesFlat,
    birdLoweredBy,
  }: {
    birdLiesFlat: boolean;
    birdLoweredBy: number;
  }) {
    const height = birdLiesFlat ? 0 : settings.emitterHeight * pxPerUnit;
    this.container.y = -(height + birdLoweredBy) / this.visualsScaleFactor;
  }

  get emitting() {
    return this._emitting;
  }

  /** Stopping lets live particles finish, like setting Emitting to false in Godot. */
  set emitting(emitting: boolean) {
    if (emitting && !this._emitting) {
      // Staggers the first emissions so the stream fills in rather than bursting.
      this.particles.forEach((particle, index) => {
        particle.spawnTimer = (index / settings.amount) * settings.lifetime;
      });
    }
    this._emitting = emitting;
  }

  update(deltaSeconds: number) {
    for (const particle of this.particles) {
      if (this._emitting) {
        particle.spawnTimer -= deltaSeconds;
        if (particle.spawnTimer <= 0) {
          this.spawn(particle);
          particle.spawnTimer = Math.max(
            particle.spawnTimer + emissionPeriod(),
            0,
          );
        }
      }

      if (particle.age >= settings.lifetime) {
        particle.sprite.visible = false;
        continue;
      }

      particle.age += deltaSeconds;
      const life = Math.min(particle.age / settings.lifetime, 1);
      particle.position = particle.position.map(
        (value, axis) => value + particle.velocity[axis] * deltaSeconds,
      );

      const { sprite } = particle;
      sprite.visible = life < 1;
      sprite.x = particle.position[0] * pxPerUnit;
      sprite.y = -particle.position[1] * pxPerUnit;
      sprite.scale.set(
        (particle.size * piecewiseLinear(scaleCurve, life) * pxPerUnit) /
          this.textureSize,
      );
      sprite.tint = rampTint(life);
    }
  }

  private spawn(particle: Particle) {
    particle.position = randomInSphere().map(
      (value) => value * settings.emissionRadius,
    );
    const speed = randomBetween(settings.velocityMin, settings.velocityMax);
    particle.velocity = randomDirection().map((value) => value * speed);
    particle.size = randomBetween(settings.scaleMin, settings.scaleMax);
    particle.age = 0;
  }
}
