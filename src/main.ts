import { logError, RenderError } from "./log";
import { renderBird } from "./render";

(() => {
  const elementsToRender = document.getElementsByClassName("bird-web-render");

  Array.from(elementsToRender).forEach(async (element, index) => {
    if (element instanceof HTMLDivElement) {
      try {
        await renderBird(element, index);
      } catch (e) {
        if (e instanceof RenderError) {
          logError(e.message, ...(e.cause ? [e.cause] : []));
          return;
        }
        logError(e);
      }
    }
  });
})();
