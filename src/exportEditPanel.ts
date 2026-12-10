import type { ThreeWindow } from "./threeStuff/threeWindow";

export interface ExportEditPanel {
  root: HTMLDivElement;
  resize: (w: number, h: number) => void;
}

export const createExportEditPanel = (
  threeWindow: ThreeWindow,
): ExportEditPanel => {
  const root = document.createElement("div");
  root.style.display = "grid";
  root.style.gridTemplate = "1fr 1fr / 1fr";
  root.style.background = "#ccc";
  //root.style.alignSelf = "right";
  const downloadButtonA = document.createElement("button");
  downloadButtonA.textContent = "Download Gear A STL";
  downloadButtonA.addEventListener("click", () => {
    threeWindow.downloadSTL(0);
  });
  downloadButtonA.style.padding = "5px";
  downloadButtonA.style.margin = "10px";
  downloadButtonA.style.fontSize = "large";
  //downloadButtonA.style.fontFamily = "serif";
  downloadButtonA.style.fontWeight = "bold";
  downloadButtonA.style.background = "#7aa";
  root.append(downloadButtonA);
  const downloadButtonB = document.createElement("button");
  downloadButtonB.textContent = "Download Gear B STL";
  downloadButtonB.addEventListener("click", () => {
    threeWindow.downloadSTL(1);
  });
  downloadButtonB.style.padding = "5px";
  downloadButtonB.style.margin = "10px";
  downloadButtonB.style.fontSize = "large";
  //downloadButtonB.style.fontFamily = "serif";
  downloadButtonB.style.fontWeight = "bold";
  downloadButtonB.style.background = "#99c";
  root.append(downloadButtonB);
  const resize = (w: number, h: number) => {
    root.style.width = `${w}px`;
    root.style.height = `${h}px`;
  };
  resize(window.innerWidth * 0.25, window.innerHeight);
  return { root, resize };
};
