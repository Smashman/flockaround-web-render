import type { Application, Container } from "pixi.js";
import type { Bird, BirdDirection, HeadDirection } from "./bird";
import { backgroundColour, transparentClearColour } from "./constants";
import { capitaliseFirstLetter, createElement } from "./utils";

/** A group of Codex CSS-only radios in a Codex field. */
const createRadioGroup = <Value extends string>({
  name,
  legend,
  options,
  selected,
  onChange,
}: {
  name: string;
  legend: string;
  options: { value: Value; label: string }[];
  selected: Value;
  onChange: (value: Value) => void;
}) => {
  const radios = options.map(({ value, label }) => {
    const id = `${name}-${value}`;

    const input = createElement("input", "cdx-radio__input");
    input.type = "radio";
    input.id = id;
    input.name = name;
    input.value = value;
    input.checked = value === selected;
    input.onchange = () => {
      if (input.checked) {
        onChange(value);
      }
    };

    const labelElement = createElement(
      "label",
      "cdx-label__label",
      createElement("span", "cdx-label__label__text", label),
    );
    labelElement.htmlFor = id;

    return createElement(
      "div",
      "cdx-radio cdx-radio--inline",
      createElement(
        "div",
        "cdx-radio__wrapper",
        input,
        createElement("span", "cdx-radio__icon"),
        createElement("div", "cdx-radio__label cdx-label", labelElement),
      ),
    );
  });

  return createElement(
    "fieldset",
    "cdx-field",
    createElement(
      "legend",
      "cdx-label",
      createElement("span", "cdx-label__label__text", legend),
    ),
    ...radios,
  );
};

/** A Codex CSS-only toggle switch. */
const createToggleSwitch = ({
  id,
  label,
  description,
  checked = false,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked?: boolean;
  onChange: (checked: boolean) => void;
}) => {
  const input = createElement("input", "cdx-toggle-switch__input");
  input.type = "checkbox";
  input.role = "switch";
  input.checked = checked;
  input.id = id;
  input.onchange = () => onChange(input.checked);

  const labelElement = createElement(
    "label",
    "cdx-label__label",
    createElement("span", "cdx-label__label__text", label),
  );
  labelElement.htmlFor = id;

  const descriptionElement = description
    ? createElement("span", "cdx-label__description", description)
    : undefined;
  if (descriptionElement) {
    descriptionElement.id = `${id}-description`;
    input.setAttribute("aria-describedby", descriptionElement.id);
    // Not a label, so it doesn't become part of the switch's accessible name.
    descriptionElement.onclick = () => input.click();
  }

  const textElement = createElement(
    "div",
    "cdx-toggle-switch__label cdx-label",
    labelElement,
    ...(descriptionElement ? [descriptionElement] : []),
  );

  const element = createElement(
    "span",
    "cdx-toggle-switch cdx-toggle-switch--align-switch",
    input,
    createElement(
      "span",
      "cdx-toggle-switch__switch",
      createElement("span", "cdx-toggle-switch__switch__grip"),
    ),
    textElement,
  );

  return {
    field: createElement("div", "cdx-field", element),
    setDisabled: (disabled: boolean) => {
      input.disabled = disabled;
      textElement.classList.toggle("cdx-label--disabled", disabled);
    },
  };
};

/** A labelled Codex CSS-only toggle button group where one button is pressed at a time. */
const createToggleButtonGroup = <Value extends string>({
  id,
  label,
  options,
  selected,
  onChange,
}: {
  id: string;
  label: string;
  options: { value: Value; label: string }[];
  selected: Value | undefined;
  onChange: (value: Value) => void;
}) => {
  const buttons = options.map(({ value, label }) => {
    const button = createElement(
      "button",
      "cdx-toggle-button cdx-toggle-button--framed",
      label,
    );
    button.type = "button";
    button.value = value;
    return button;
  });

  const setPressed = (pressedValue: Value | undefined) => {
    buttons.forEach((button) => {
      const isPressed = button.value === pressedValue;
      button.classList.toggle("cdx-toggle-button--toggled-on", isPressed);
      button.ariaPressed = String(isPressed);
    });
  };
  setPressed(selected);

  buttons.forEach((button, index) => {
    button.onclick = () => {
      const { value } = options[index];
      setPressed(value);
      onChange(value);
    };
  });

  const labelId = `${id}-label`;
  const labelElement = createElement(
    "div",
    "cdx-label",
    createElement("span", "cdx-label__label__text", label),
  );
  labelElement.id = labelId;

  const group = createElement("div", "cdx-toggle-button-group", ...buttons);
  group.role = "group";
  group.setAttribute("aria-labelledby", labelId);

  return {
    field: createElement("div", "cdx-field", labelElement, group),
    buttons,
    setPressed,
  };
};

/** A Codex CSS-only accordion */
const createAccordion = (title: string, ...content: Node[]) => {
  const accordion = createElement(
    "details",
    "cdx-accordion",
    createElement(
      "summary",
      "",
      createElement(
        "h3",
        "cdx-accordion__header",
        createElement("span", "cdx-accordion__header__title", title),
      ),
    ),
    createElement("div", "cdx-accordion__content", ...content),
  );
  return accordion;
};

export const createControls = (
  bird: Bird,
  app: Application,
  index: number,
  cameraOverlay: Container,
  updateCameraOverlayTint: () => void,
) => {
  const idPrefix = `bird-web-render-${index}`;

  const poseGroup = createRadioGroup({
    name: `${idPrefix}-pose`,
    legend: "Pose",
    options: bird.poseOptions.map((poseName) => ({
      value: poseName,
      label:
        poseName === "moving"
          ? bird.movingPoseLabel
          : capitaliseFirstLetter(poseName),
    })),
    selected: bird.pose,
    onChange: (pose) => {
      bird.setPose(pose);
      updatePoseDependentControls();
    },
  });

  const birdDirections: BirdDirection[] = ["left", "right"];
  const birdDirectionGroup = createToggleButtonGroup({
    id: `${idPrefix}-bird-direction`,
    label: "Bird direction",
    options: birdDirections.map((birdDirection) => ({
      value: birdDirection,
      label: capitaliseFirstLetter(birdDirection),
    })),
    selected: bird.birdDirection,
    onChange: (birdDirection) => {
      bird.setBirdDirection(birdDirection);
      updatePoseDependentControls();
    },
  });

  const headDirections: HeadDirection[] = ["left", "towards", "right", "away"];
  const headDirectionGroup = createToggleButtonGroup({
    id: `${idPrefix}-head-direction`,
    label: "Head direction",
    options: headDirections.map((headDirection) => ({
      value: headDirection,
      label: capitaliseFirstLetter(headDirection),
    })),
    selected: bird.headDirection,
    onChange: (headDirection) => bird.setHeadDirection(headDirection),
  });

  const danceSwitch = createToggleSwitch({
    id: `${idPrefix}-dance`,
    label: "Dance",
    description: "Bobs the bird's body, as it does in the game when standing.",
    checked: true,
    onChange: (checked) => bird.setDancing(checked),
  });

  const laughSwitch = createToggleSwitch({
    id: `${idPrefix}-laugh`,
    label: "Laugh",
    description: "Shakes the bird's head, as it does in the game when calling.",
    onChange: (checked) => bird.setLaughing(checked),
  });

  /** Shows the head the pose or bird direction picked, and disables anything the pose doesn't allow. */
  const updatePoseDependentControls = () => {
    birdDirectionGroup.buttons.forEach((button) => {
      button.disabled = !bird.canChangeDirection;
    });
    headDirectionGroup.setPressed(bird.headDirection);
    headDirectionGroup.buttons.forEach((button, index) => {
      button.disabled = !bird.canFaceHead(headDirections[index]);
    });
    danceSwitch.setDisabled(!bird.canDance);
    laughSwitch.setDisabled(!bird.canLaugh);
  };
  updatePoseDependentControls();

  const shinySwitch = createToggleSwitch({
    id: `${idPrefix}-shiny`,
    label: "Shiny bird!",
    description:
      "Renders the bird with its shiny material and sparkles.\nJust like in the game, the stripes are not visible on black or white and are barely visible on grey.\nThe sparkles emit from the same place as in the game, even if it looks odd.",
    onChange: (checked) => bird.setShiny(checked),
  });

  const perfectPhotoSwitch = createToggleSwitch({
    id: `${idPrefix}-perfect-photo`,
    label: "Three-star photo",
    description:
      "Frames the bird as it would be in a three-star photo, and shows the camera's viewfinder.",
    onChange: (checked) => {
      bird.setPerfectPhoto(checked);
      cameraOverlay.visible = checked;
    },
  });

  const backgroundSwitch = createToggleSwitch({
    id: `${idPrefix}-background`,
    label: "Show background",
    description: "Enable if the bird's colours blend into the background.",
    onChange: (checked) => {
      app.renderer.background.color = checked
        ? backgroundColour
        : transparentClearColour;
      app.renderer.background.alpha = checked ? 1 : 0;
      updateCameraOverlayTint();
    },
  });

  return createAccordion(
    "Controls",
    poseGroup,
    birdDirectionGroup.field,
    headDirectionGroup.field,
    shinySwitch.field,
    perfectPhotoSwitch.field,
    ...(bird.hasDance ? [danceSwitch.field] : []),
    ...(bird.hasLaugh ? [laughSwitch.field] : []),
    backgroundSwitch.field,
  );
};
