export type GearMode = "edit" | "simulate" | "export";

export interface ModeSwitchPanel {
  root: HTMLDivElement;
  getGearMode: () => GearMode;
  setGearMode: (mode: GearMode) => void;
  bindResizeObserver: (container: HTMLElement) => void;
}

export const createModeSwitchPanel = (): ModeSwitchPanel => {
  const root = document.createElement("div");
  const topContainer = document.createElement("div");
  const editModeButton = document.createElement("button");
  const simulateModeButton = document.createElement("button");
  const exportModeButton = document.createElement("button");
  const trickyPadding = 30;
  let gearMode: GearMode = "simulate";
  editModeButton.textContent = "edit";
  simulateModeButton.textContent = "2d simulate";
  exportModeButton.textContent = "3d export";
  exportModeButton.style.marginLeft = "auto";
  root.style.position = "absolute";
  root.style.top = `${trickyPadding}px`;
  root.style.left = `${trickyPadding}px`;
  topContainer.style.width = "100%";
  topContainer.style.display = "flex";

  const modeToggleHint = document.createElement("p");
  modeToggleHint.textContent = "Press tab to toggle modes";

  topContainer.append(editModeButton, simulateModeButton, exportModeButton);
  root.append(topContainer, modeToggleHint);

  const setGearMode = (mode: GearMode) => {
    editModeButton.style.background = "white";
    editModeButton.style.color = "black";
    simulateModeButton.style.background = "white";
    simulateModeButton.style.color = "black";
    exportModeButton.style.background = "white";
    exportModeButton.style.color = "black";
    gearMode = mode;
    if (gearMode === "edit") {
      editModeButton.style.background = "blue";
      editModeButton.style.color = "white";
    } else if (gearMode === "simulate") {
      simulateModeButton.style.background = "blue";
      simulateModeButton.style.color = "white";
    } else {
      exportModeButton.style.background = "blue";
      exportModeButton.style.color = "white";
    }
  };
  const getGearMode = () => gearMode;
  editModeButton.onclick = () => setGearMode("edit");
  simulateModeButton.onclick = () => setGearMode("simulate");
  exportModeButton.onclick = () => setGearMode("export");

  const bindResizeObserver = (container: HTMLElement) => {
    const containerObserver = new ResizeObserver((entries) => {
      const isVisible = container.checkVisibility();
      if (isVisible) {
        for (const entry of entries) {
          const { width } = entry.contentRect;
          root.style.width = `${width - 2 * trickyPadding}px`;
        }
      }
    });
    containerObserver.observe(container);
  };

  setGearMode("simulate");

  return { root, setGearMode, getGearMode, bindResizeObserver };
};
