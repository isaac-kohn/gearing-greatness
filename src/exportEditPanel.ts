import type { ThreeWindow } from "./threeStuff/threeWindow";

export interface ExportEditPanel {
  root: HTMLDivElement;
}

export const createExportEditPanel = (
  threeWindow: ThreeWindow,
): ExportEditPanel => {
  const root = document.createElement("div");
  const downloadButtonA = document.createElement("button");
  downloadButtonA.textContent = "Download STL A";
  downloadButtonA.addEventListener("click", () => {
    threeWindow.downloadSTL(0);
  });
  root.append(downloadButtonA);
  const downloadButtonB = document.createElement("button");
  downloadButtonB.textContent = "Download STL B";
  downloadButtonB.addEventListener("click", () => {
    threeWindow.downloadSTL(1);
  });
  root.append(downloadButtonB);
  return { root };
};
