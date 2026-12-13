import { Application, Container, Graphics } from "pixi.js";
import * as v from "valibot";
import { Bird } from "./bird";
import { webRenderBirdConfigSchema } from "./configSchema";
import {
  canvasDimension,
  DEBUG_MODE,
  transparentClearColour,
} from "./constants";
import { createControls } from "./controls";
import { RenderError, withRenderError } from "./log";
import "./main.css";

const viewfinderDimension = canvasDimension * 0.85;

/** The gap between canvas and controls, plus the box's padding and border. */
const wideLayoutSpacing = 50;

/** Lays the controls out open beside the canvas, synchronously so nothing is painted, to measure their natural width. */
const measureWideControlsWidth = (
  renderElement: HTMLElement,
  controls: HTMLDetailsElement,
) => {
  const wasOpen = controls.open;
  renderElement.classList.add("wide");
  controls.open = true;
  const width = controls.getBoundingClientRect().width;
  renderElement.classList.remove("wide");
  controls.open = wasOpen;
  return width;
};

const initialisePixiApp = async (layoutElement: HTMLDivElement) => {
  const app = new Application();
  await app.init({
    backgroundAlpha: 0,
    backgroundColor: transparentClearColour,
    width: canvasDimension,
    height: canvasDimension,
    preference: "webgl",
  });

  layoutElement.append(app.canvas);

  return app;
};

const getConfigAndImages = async (renderElement: HTMLDivElement) => {
  const configText = renderElement.querySelector(".config")?.textContent;
  if (!configText) {
    throw new RenderError("Config text not available. Exiting");
  }
  const configJson: unknown = withRenderError(
    () => JSON.parse(configText),
    "Config is not valid JSON. Exiting",
  );
  const configResult = v.safeParse(webRenderBirdConfigSchema, configJson);
  if (!configResult.success) {
    throw new RenderError(
      `Config is invalid. Exiting\n${v.summarize(configResult.issues)}`,
    );
  }
  const config = configResult.output;

  // MediaWiki's [[File:]] puts the class on either the img or its wrapper, depending on version.
  const headSheetElement = renderElement.querySelector(
    "img.head-spritesheet, .head-spritesheet img",
  );
  if (!headSheetElement || !(headSheetElement instanceof HTMLImageElement)) {
    throw new RenderError("Head spritesheet not available. Exiting");
  }

  const bodySheetElement = renderElement.querySelector(
    "img.body-spritesheet, .body-spritesheet img",
  );
  if (!bodySheetElement || !(bodySheetElement instanceof HTMLImageElement)) {
    throw new RenderError("Body spritesheet not available. Exiting");
  }

  // Shared by every bird, so the wiki outputs it once per page, outside the render elements.
  const commonImagesElement = document.getElementById(
    "bird-web-render-common-images",
  );
  if (!commonImagesElement) {
    throw new RenderError("Common images not available. Exiting");
  }
  const sparkleImage = commonImagesElement.querySelector(
    "img.sparkle-particle, .sparkle-particle img",
  );
  if (!sparkleImage || !(sparkleImage instanceof HTMLImageElement)) {
    throw new RenderError("Sparkle image not available. Exiting");
  }

  const imageLoadError = new RenderError("Image failed to load. Exiting");

  // Ensure images are loaded
  await Promise.all(
    [headSheetElement, bodySheetElement, sparkleImage].map(
      (element) =>
        new Promise<void>((resolve, reject) => {
          if (element.complete) {
            if (element.naturalWidth && element.naturalHeight) {
              resolve();
            } else {
              reject(imageLoadError);
            }
            return;
          }
          element.loading = "eager";
          element.addEventListener("load", () => resolve());
          element.addEventListener("error", () => {
            reject(imageLoadError);
          });
        }),
    ),
  );

  return { config, headSheetElement, bodySheetElement, sparkleImage };
};

export const renderBird = async (
  renderElement: HTMLDivElement,
  index: number,
) => {
  const { config, headSheetElement, bodySheetElement, sparkleImage } =
    await getConfigAndImages(renderElement);

  // Build the bird before the app so a bad config fails before a canvas is added to the page. Pixi only uploads textures/shaders on first render.
  const bird = withRenderError(
    () =>
      new Bird({
        config,
        headSheetElement,
        bodySheetElement,
        sparkleImage,
        viewfinderDimension,
      }),
    "Unknown bird error occurred. Exiting",
  );

  // Holds the canvas and controls, so the render element itself can measure the space available.
  const layoutElement = document.createElement("div");
  layoutElement.className = "bird-web-render__layout";
  renderElement.append(layoutElement);

  const app = await initialisePixiApp(layoutElement);

  const mainContainer = new Container();
  mainContainer.position.x = canvasDimension / 2;
  mainContainer.position.y = canvasDimension / 2 + viewfinderDimension / 2;

  app.stage.addChild(mainContainer);

  mainContainer.addChild(bird.container);

  if (DEBUG_MODE) {
    const debugContainer = new Container();
    debugContainer.zIndex = 100;
    debugContainer.x = canvasDimension / 2;
    debugContainer.y = canvasDimension / 2;

    app.stage.addChild(debugContainer);

    const centrePoint = new Graphics().circle(0, 0, 5).stroke({
      width: 2,
      color: "#00ff00",
    });

    const footPoint = new Graphics()
      .circle(0, viewfinderDimension / 2, 5)
      .stroke({
        width: 2,
        color: "red",
      });
    const headPoint = new Graphics()
      .circle(0, -viewfinderDimension / 2, 5)
      .stroke({
        width: 2,
        color: "yellow",
      });

    const encompassingCircle = new Graphics()
      .circle(0, 0, viewfinderDimension / 2)
      .stroke({
        width: 2,
        color: "rebeccapurple",
      });

    const viewfinderLine = new Graphics()
      .moveTo(0, -viewfinderDimension / 2)
      .lineTo(0, viewfinderDimension / 2)
      .stroke({ width: 2, color: "white" });

    debugContainer.addChild(
      centrePoint,
      footPoint,
      headPoint,
      encompassingCircle,
      viewfinderLine,
    );
  }

  const controls = createControls(bird, app, index);

  layoutElement.append(controls);
  renderElement.classList.add("success");

  const wideLayoutMinWidth =
    canvasDimension +
    measureWideControlsWidth(renderElement, controls) +
    wideLayoutSpacing;

  const layoutObserver = new ResizeObserver(([entry]) => {
    const wide = entry.contentRect.width >= wideLayoutMinWidth;
    if (wide === renderElement.classList.contains("wide")) {
      return;
    }
    renderElement.classList.toggle("wide", wide);
    if (wide) {
      controls.open = true;
    }
  });
  layoutObserver.observe(renderElement);

  app.ticker.add((ticker) => {
    bird.updateTime(ticker.deltaMS);
  });
};
