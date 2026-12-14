import { logError, RenderError } from "./log";
import { renderBird } from "./render";
import { createElement } from "./utils";

/** Replaces anything already rendered with an inline Codex CSS-only error message, so the reader doesn't see an empty space. */
const showError = (renderElement: HTMLDivElement) => {
  renderElement.querySelector(".bird-web-render__layout")?.remove();

  const message = createElement(
    "div",
    "cdx-message cdx-message--inline cdx-message--error",
    createElement("span", "cdx-message__icon"),
    createElement(
      "div",
      "cdx-message__content",
      "Bird preview couldn't be displayed. Refreshing the page may help.",
    ),
  );
  message.role = "alert";
  renderElement.append(message);
};

const elementsToRender = document.getElementsByClassName("bird-web-render");

Array.from(elementsToRender).forEach(async (element, index) => {
  if (element instanceof HTMLDivElement) {
    try {
      await renderBird(element, index);
    } catch (e) {
      showError(element);
      if (e instanceof RenderError) {
        logError(e.message, ...(e.cause ? [e.cause] : []));
        return;
      }
      logError(e);
    }
  }
});
