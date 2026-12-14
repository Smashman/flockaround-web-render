const controlsOpenKey = "birdRenderer-controls-open";

/** Whether the reader last left the controls open, on any page. Open if they haven't chosen, or the browser blocks storage. */
export const loadControlsOpen = () => {
  try {
    return localStorage.getItem(controlsOpenKey) !== "false";
  } catch {
    return true;
  }
};

export const saveControlsOpen = (open: boolean) => {
  try {
    localStorage.setItem(controlsOpenKey, String(open));
  } catch {
    // The controls still work without being remembered.
  }
};
