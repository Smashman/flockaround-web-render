import { Application, Container, Sprite, Texture } from "pixi.js";
import * as v from "valibot";
import { Bird } from "./bird";
import { webRenderBirdConfigSchema } from "./configSchema";
import { canvasDimension, transparentClearColour } from "./constants";
import { createControls } from "./controls";
import { logError, RenderError, withRenderError } from "./log";
import "./main.css";
import { loadControlsOpen, saveControlsOpen } from "./settings";

const root = document.documentElement;

/** The game camera's overlay, which marks the middle of the photo. Its image covers the whole photo, which is the canvas here. */
const createCameraOverlay = (
  cameraOverlayImage: HTMLImageElement,
  app: Application,
) => {
  const cameraOverlay = new Sprite(Texture.from(cameraOverlayImage));
  cameraOverlay.setSize(canvasDimension);
  cameraOverlay.visible = false;

  /** The overlay is white, so it needs darkening to show on the light theme, unless the canvas has its own background. */
  const updateCameraOverlayTint = () => {
    const isOnLightTheme =
      root.classList.contains("view-light") &&
      app.renderer.background.alpha === 0;
    cameraOverlay.tint = isOnLightTheme ? "black" : "white";
  };
  updateCameraOverlayTint();

  new MutationObserver(updateCameraOverlayTint).observe(root, {
    attributeFilter: ["class"],
  });

  return { cameraOverlay, updateCameraOverlayTint };
};

/** The gap between canvas and controls, plus the box's padding and border. */
const wideLayoutSpacing = 50;

const initialisePixiApp = async (layoutElement: HTMLDivElement) => {
  const app = new Application();
  await app.init({
    backgroundAlpha: 0,
    backgroundColor: transparentClearColour,
    width: canvasDimension,
    height: canvasDimension,
    // Draws at the screen's own resolution, so high-density screens don't have to stretch the canvas.
    resolution: window.devicePixelRatio,
    autoDensity: true,
    preference: "webgl",
    // Nothing here is interactive, and Pixi's pointer handling would stop touches on the canvas from scrolling the page.
    eventFeatures: {
      move: false,
      globalMove: false,
      click: false,
      wheel: false,
    },
  });
  // Pixi sets a fixed height, which would squash the canvas when the stylesheet narrows it.
  app.canvas.style.height = "auto";
  // Pixi sets this even with its pointer handling turned off.
  app.canvas.style.touchAction = "";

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

  // Shared by every bird, so the wiki outputs them once per page, outside the render elements.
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

  const cameraOverlayImage = commonImagesElement.querySelector(
    "img.camera-overlay, .camera-overlay img",
  );
  if (
    !cameraOverlayImage ||
    !(cameraOverlayImage instanceof HTMLImageElement)
  ) {
    throw new RenderError("Camera overlay image not available. Exiting");
  }

  const imageLoadError = new RenderError("Image failed to load. Exiting");

  // Ensure images are loaded
  await Promise.all(
    [headSheetElement, bodySheetElement, sparkleImage, cameraOverlayImage].map(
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

  return {
    config,
    headSheetElement,
    bodySheetElement,
    sparkleImage,
    cameraOverlayImage,
  };
};

export const renderBird = async (
  renderElement: HTMLDivElement,
  index: number,
) => {
  const {
    config,
    headSheetElement,
    bodySheetElement,
    sparkleImage,
    cameraOverlayImage,
  } = await getConfigAndImages(renderElement);

  // Build the bird before the app so a bad config fails before a canvas is added to the page. Pixi only uploads textures/shaders on first render.
  const bird = withRenderError(
    () =>
      new Bird({
        config,
        headSheetElement,
        bodySheetElement,
        sparkleImage,
      }),
    "Unknown bird error occurred. Exiting",
  );

  // Holds the canvas and controls, so the render element itself can measure the space available.
  const layoutElement = document.createElement("div");
  layoutElement.className = "bird-web-render__layout";
  renderElement.append(layoutElement);

  const app = await initialisePixiApp(layoutElement);

  // Browsers limit how many WebGL contexts can be active, and drop the oldest when a page goes over.
  app.canvas.addEventListener("webglcontextlost", () => {
    logError(
      "The browser stopped the WebGL on the following canvas, possibly because the page has too many birds.",
      app.canvas,
    );
  });

  const mainContainer = new Container();
  mainContainer.position.x = canvasDimension / 2;
  mainContainer.position.y = canvasDimension / 2;

  app.stage.addChild(mainContainer);

  mainContainer.addChild(bird.container);

  const { cameraOverlay, updateCameraOverlayTint } = createCameraOverlay(
    cameraOverlayImage,
    app,
  );
  app.stage.addChild(cameraOverlay);

  const controls = createControls(
    bird,
    app,
    index,
    cameraOverlay,
    updateCameraOverlayTint,
  );

  controls.open = loadControlsOpen();
  controls.addEventListener("toggle", () => {
    // Opening on page load or in the wide layout also fires this, but isn't the reader's choice.
    if (
      !renderElement.classList.contains("wide") &&
      controls.open !== loadControlsOpen()
    ) {
      saveControlsOpen(controls.open);
    }
  });

  layoutElement.append(controls);
  renderElement.classList.add("success");

  const wideLayoutControlsMinWidth = 400;
  const wideLayoutMinWidth =
    canvasDimension + wideLayoutControlsMinWidth + wideLayoutSpacing;

  const layoutObserver = new ResizeObserver(([entry]) => {
    const wide = entry.contentRect.width >= wideLayoutMinWidth;
    if (wide === renderElement.classList.contains("wide")) {
      return;
    }
    renderElement.classList.toggle("wide", wide);
    controls.open = wide || loadControlsOpen();
  });
  layoutObserver.observe(renderElement);

  app.ticker.add((ticker) => {
    bird.updateTime(ticker.deltaMS);
  });
};
