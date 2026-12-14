import "./dev.css";

const lightModeCheckbox =
  document.querySelector<HTMLInputElement>("#enable-light-mode");
if (lightModeCheckbox) {
  lightModeCheckbox.addEventListener("change", () => {
    if (lightModeCheckbox.checked) {
      document.documentElement.classList.replace("view-dark", "view-light");
    } else {
      document.documentElement.classList.replace("view-light", "view-dark");
    }
  });
}
