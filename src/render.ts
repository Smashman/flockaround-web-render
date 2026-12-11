import { Application, Container, Graphics } from "pixi.js";
import * as v from "valibot";
import { Bird } from "./bird";
import { webRenderBirdConfigSchema } from "./configSchema";
import { DEBUG_MODE } from "./constants";
import { createControls } from "./controls";
import { RenderError, withRenderError } from "./log";
import "./style.css";

const canvasDimension = 300;
// In-game camera viewfinder = 45%
// const viewfinderDimension = canvasDimension * 0.45;

const viewfinderDimension = canvasDimension * 0.85;

const initialisePixiApp = async (renderElement: HTMLDivElement) => {
  const app = new Application();
  await app.init({
    backgroundColor: "#348096",
    width: canvasDimension,
    height: canvasDimension,
    preference: "webgl",
  });

  renderElement.append(app.canvas);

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

  const imageLoadError = new RenderError("Image failed to load. Exiting");

  // Ensure images are loaded
  await Promise.all(
    [headSheetElement, bodySheetElement].map(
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

  return { config, headSheetElement, bodySheetElement };
};

export const renderBird = async (
  renderElement: HTMLDivElement,
  index: number,
) => {
  const { config, headSheetElement, bodySheetElement } =
    await getConfigAndImages(renderElement);

  // Build the bird before the app so a bad config fails before a canvas is added to the page. Pixi only uploads textures/shaders on first render.
  const bird = withRenderError(
    () =>
      new Bird({
        config,
        headSheetElement,
        bodySheetElement,
        viewfinderDimension,
      }),
    "Unknown bird error occurred. Exiting",
  );

  const app = await initialisePixiApp(renderElement);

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

  const controlsDiv = createControls(bird, index);

  renderElement.append(controlsDiv);
  renderElement.style.width = `${canvasDimension}px`;
  renderElement.classList.add("success");

  app.ticker.add((ticker) => {
    bird.updateTime(ticker.deltaMS);
  });
};
