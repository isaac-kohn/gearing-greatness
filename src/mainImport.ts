import "./style.css";

import {
  drawClosedPolygonWithHoles,
  drawGear,
  drawPoint,
  drawPolygonalChain,
  drawSelectGear,
} from "./canvasStuff/drawGeometry";
import {
  createConjugateGear,
  createGearFromPolarParam,
  type Gear,
} from "./generate/gear";
import { createThreeWindow, type ThreeWindow } from "./threeStuff/threeWindow";
import {
  compileGearToPolygon,
  polygonToExtrudedMesh,
  type PolygonWithHoles,
} from "./threeStuff/compileGear";
import { STUDWIDTH } from "./generate/crossHoleShape";
import { drawCameraBox } from "./canvasScenes/stickFigure";
import {
  add,
  copyVertexArray,
  distance,
  dot,
  magnitude,
  perp,
  polarToVertex,
  scale,
  setMagnitude,
  sub,
  toWorld,
  vertexToPolar,
  type CornerRect,
  type Line,
  type Orientation,
  type PolarVector,
  type Vector2d,
} from "./generate/vector";
import { drawPointCloud } from "./canvasScenes/rotatingBlanks";
import {
  createConjugatePitchCurve,
  findConjCenterDistByPolarArray,
  findConjPitchCurveByPolarArray,
  findConjugateCenterDistance,
  type PitchCurve,
} from "./generate/pitchCurve";
import {
  discretePolarArrayToPolarParameterization,
  discretizePolarParamaterization,
  normalizePolarParam,
  tangentAtIndexOfVertexArray,
  type PolarParamaterization,
} from "./generate/calc";
import type { PolygonalLoop } from "./generate/polygonalLoop";
import {
  createPitchCurveInput,
  type PitchCurveInput,
} from "./mathLiveStuff/pitchCurveInput";
import {
  createPreviewContainer,
  CreatePreviewTab,
  type PreviewContainer,
} from "./previewTab";
import { previewTabs } from "./previewTabsDefined";
import { scanlines } from "three/examples/jsm/tsl/display/CRT.js";
import { createGearEditPanel } from "./gearEditPanel";
import { createModeSwitchPanel, type ModeSwitchPanel } from "./modeSwitchPanel";
import { error, Vector3 } from "three";
import { createExportEditPanel, type ExportEditPanel } from "./exportEditPanel";

interface GearGenParams {
  polarParamaterization: PolarParamaterization;
  numTeeth: number;
  pressureAngle: number;
  desiredAxleDistance: number;
  renderFidelity: number;
  fidelity: number;
  // orientation: Orientation;
  normalizeSize: number;
}

export interface AppState {
  isDragging: boolean;
  gearsNeedRegen: boolean;
  isCanvasLooping: boolean;
  mouseClientPosition: Vector2d;
  canvas?: HTMLCanvasElement;
  threeCanvas?: ThreeWindow;
  context?: CanvasRenderingContext2D;
  previewTabWindow?: PreviewContainer;
  previousTabIndex?: number;
  modeSwitchPanel: ModeSwitchPanel;
  gearGenParams: GearGenParams;
  gearA?: Gear;
  gearB?: Gear;
  selectedGearForcedAngle: number;
  selectedGear?: Gear;
  selectedGearConjugate?: Gear;
  selectedIndex?: number;
  selectedNormalLine?: Line;
  selectedOriginalDiscreteLoopVertices?: Vector2d[];
  selectedConjugateOriginalDiscreteLoopVertices?: Vector2d[];
  originalConjugateDistance?: number;
  polygonGearA?: PolygonWithHoles;
  polygonGearB?: PolygonWithHoles;
  mainModeDiv: HTMLDivElement;
  exportEditPanel?: ExportEditPanel;
  //UI: AppUI;
}

export let APPSTATE: AppState = {
  //gearMode: "simulate",
  isDragging: false,
  gearsNeedRegen: false,
  isCanvasLooping: false,
  selectedGearForcedAngle: 0,
  mouseClientPosition: { x: 0, y: 0 },
  /*UI: {
    editModeButton: document.createElement("button"),
    simulateModeButton: document.createElement("button"),
    pitchCurveInput: createPitchCurveInput(),
  },*/
  modeSwitchPanel: createModeSwitchPanel(),
  gearGenParams: {
    desiredAxleDistance: 4 * STUDWIDTH,
    numTeeth: 35,
    normalizeSize: 300,
    pressureAngle: (30 * Math.PI) / 180,
    polarParamaterization: {
      fn: (u) => {
        return { mag: 100, angle: u };
      },
      domainMin: 0,
      domainMax: 2 * Math.PI,
    },
    fidelity: 4000,
    renderFidelity: 400,
  },
  mainModeDiv: document.createElement("div"),
};

const pitchEditFalloff = (t: number, radius: number, strength: number) => {
  if (Math.abs(t) < Math.abs(radius))
    return strength * 0.5 * (Math.cos((Math.PI * Math.abs(t)) / radius) + 1);
  return 0;
};

const toggleGearMode = () => {
  APPSTATE.isDragging = false;
  const { modeSwitchPanel } = APPSTATE;
  if (modeSwitchPanel.getGearMode() === "edit")
    modeSwitchPanel.setGearMode("simulate");
  else if (modeSwitchPanel.getGearMode() === "simulate")
    modeSwitchPanel.setGearMode("edit");
};

const clientPositionToCanvasPosition = (clientPosition: Vector2d): Vector2d => {
  const { canvas, context } = APPSTATE;
  if (!canvas || !context) throw Error;
  // 1. Map to raw canvas backing store pixels (DPI scaling)
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const canvasX = (clientPosition.x - rect.left) * scaleX;
  const canvasY = (clientPosition.y - rect.top) * scaleY;
  // 2. Reverse the context transforms (center offset & flipped Y-axis)
  const inv = context.getTransform().invertSelf();
  const x = canvasX * inv.a + canvasY * inv.c + inv.e;
  const y = canvasX * inv.b + canvasY * inv.d + inv.f;
  return { x, y };
};

const listenForLoopIntersection = (mousePosition: Vector2d) => {
  mousePosition = clientPositionToCanvasPosition(mousePosition);
  if (!APPSTATE.gearA || !APPSTATE.gearB) return;
  const MINACTIVEDIST = 20;
  // brute force method
  const verticesA = APPSTATE.gearA.pitchCurve.renderedDiscreteLoop.vertices;
  const verticesB = APPSTATE.gearB.pitchCurve.renderedDiscreteLoop.vertices;
  const orientationA = APPSTATE.gearA.orientation;
  const orientationB = APPSTATE.gearB.orientation;
  const findClosestVertexIndex = (vertices: Vector2d[]): [number, number] => {
    let smallestDist = Infinity;
    let smallestIndex = -1;
    for (let i = 0; i < vertices.length; i++) {
      const thisDist = distance(vertices[i], mousePosition);
      if (thisDist < smallestDist) {
        smallestDist = thisDist;
        smallestIndex = i;
      }
    }
    return [smallestIndex, smallestDist];
  };
  const [closestIndexA, closestDistA] = findClosestVertexIndex(
    verticesA.map((v) => toWorld(v, orientationA)),
  );
  const [closestIndexB, closestDistB] = findClosestVertexIndex(
    verticesB.map((v) => toWorld(v, orientationB)),
  );
  if (Math.min(closestDistA, closestDistB) > MINACTIVEDIST) {
    APPSTATE.selectedGear = undefined;
    APPSTATE.selectedIndex = undefined;
    APPSTATE.selectedNormalLine = undefined;
    APPSTATE.selectedGearConjugate = undefined;
  } else if (closestDistA < closestDistB) {
    APPSTATE.selectedGear = APPSTATE.gearA;
    APPSTATE.selectedGearConjugate = APPSTATE.gearB;
    APPSTATE.selectedIndex = closestIndexA;
    APPSTATE.selectedGearForcedAngle = APPSTATE.gearA.orientation.rotation;
    const v0 =
      APPSTATE.gearA.pitchCurve.renderedDiscreteLoop.vertices[closestIndexA];
    const normalVector = perp(
      APPSTATE.gearA.pitchCurve.renderedDiscreteLoop.tangentAtIndex(
        closestIndexA,
      ),
    );
    APPSTATE.selectedNormalLine = { v0, v1: add(normalVector, v0) };
    APPSTATE.selectedOriginalDiscreteLoopVertices = copyVertexArray(
      APPSTATE.gearA.pitchCurve.renderedDiscreteLoop.vertices,
    );
    APPSTATE.selectedConjugateOriginalDiscreteLoopVertices = copyVertexArray(
      APPSTATE.gearB.pitchCurve.renderedDiscreteLoop.vertices,
    );
    APPSTATE.originalConjugateDistance = distance(
      APPSTATE.gearA.getCenter(),
      APPSTATE.gearB.getCenter(),
    );
  } else {
    // I just disabled editing the conjugate pitch curve because it was a pain in my ass lol
    /*
    APPSTATE.selectedGear = APPSTATE.gearB;
    APPSTATE.selectedGearConjugate = APPSTATE.gearA;
    APPSTATE.selectedIndex = closestIndexB;
    APPSTATE.selectedGearForcedAngle = APPSTATE.gearB.orientation.rotation;
    const v0 =
      APPSTATE.gearB.pitchCurve.renderedDiscreteLoop.vertices[closestIndexB];
    const normalVector = perp(
      APPSTATE.gearB.pitchCurve.renderedDiscreteLoop.tangentAtIndex(
        closestIndexB,
      ),
    );
    APPSTATE.selectedNormalLine = { v0, v1: add(normalVector, v0) };
    APPSTATE.selectedOriginalDiscreteLoopVertices = copyVertexArray(
      APPSTATE.gearB.pitchCurve.renderedDiscreteLoop.vertices,
    );
    APPSTATE.selectedConjugateOriginalDiscreteLoopVertices = copyVertexArray(
      APPSTATE.gearA.pitchCurve.renderedDiscreteLoop.vertices,
    );
    APPSTATE.originalConjugateDistance = distance(
      APPSTATE.gearA.getCenter(),
      APPSTATE.gearB.getCenter(),
    );*/
  }
};

const cancelDragOperation = () => {
  APPSTATE.isDragging = false;
  if (
    APPSTATE.selectedGear === undefined ||
    APPSTATE.selectedOriginalDiscreteLoopVertices === undefined
  )
    return;
  APPSTATE.selectedGear.pitchCurve.renderedDiscreteLoop.vertices =
    APPSTATE.selectedOriginalDiscreteLoopVertices;
  APPSTATE.selectedGearConjugate!.pitchCurve.renderedDiscreteLoop.vertices =
    APPSTATE.selectedConjugateOriginalDiscreteLoopVertices!;
  const isOnRight = APPSTATE.selectedGearConjugate!.isConjugate ? 1 : -1; // very very disturbing code
  APPSTATE.selectedGearConjugate!.setCenter(
    add(APPSTATE.selectedGear.getCenter(), {
      x: isOnRight * APPSTATE.originalConjugateDistance!,
      y: 0,
    }),
  );
  centerGears();
  APPSTATE.selectedGear.setDirection(APPSTATE.selectedGearForcedAngle);
};

const bootEventListeners = () => {
  window.addEventListener("resize", () => {
    // throttling resize like this results in ugly screen flashes when resizing
    /*if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeAllUIForNewAspectRatio();
      resizeQueued = false;
    });*/
    resizeAllUIForNewAspectRatio();
  });
  // tab to toggle gear mode
  window.addEventListener("keydown", (e) => {
    const activeTag = document?.activeElement?.tagName.toLowerCase() || "none";
    if (e.key === "Escape" && APPSTATE.isDragging) {
      cancelDragOperation();
    }
    const isTyping =
      activeTag === "input" ||
      activeTag === "textarea" ||
      activeTag === "select";
    if (isTyping) return;
    if (e.key === "Tab") {
      e.preventDefault();
      cancelDragOperation();
      toggleGearMode();
    }
  });
  let hoverQueued = false;
  window.addEventListener("mousemove", (e) => {
    if (hoverQueued) return;
    hoverQueued = true;
    requestAnimationFrame(() => {
      APPSTATE.mouseClientPosition = { x: e.clientX, y: e.clientY };
      APPSTATE.previewTabWindow?.checkMouseIntersection(
        APPSTATE.mouseClientPosition,
      );
      APPSTATE.previewTabWindow?.rerender();
      hoverQueued = false;
    });
  });
  window.addEventListener("mousedown", (e) => {
    // pitch curve gallery window
    if (APPSTATE.previewTabWindow !== undefined) {
      console.log("poo");
      APPSTATE.previewTabWindow.checkMouseIntersection(
        APPSTATE.mouseClientPosition,
      );
      const hoveredIndex = APPSTATE.previewTabWindow.getHoveredIndex();
      if (hoveredIndex >= 0) {
        APPSTATE.previewTabWindow.setSelectedIndex(hoveredIndex);
      }
      APPSTATE.previewTabWindow.rerender();
      const selectedTabIndex = APPSTATE.previewTabWindow.getSelectedIndex();
      if (
        APPSTATE.previousTabIndex !== selectedTabIndex &&
        APPSTATE.selectedGear === undefined
      ) {
        APPSTATE.previousTabIndex = selectedTabIndex;
        APPSTATE.gearGenParams.polarParamaterization =
          APPSTATE.previewTabWindow.tabs[
            selectedTabIndex
          ].polarParamaterization;
        regenerateGears();
      }
    }
    // gear window
    if (APPSTATE.modeSwitchPanel.getGearMode() === "edit") {
      if (!APPSTATE.isDragging && APPSTATE.selectedGear !== undefined) {
        APPSTATE.isDragging = true;
        APPSTATE.gearA!.renderMode = "grab";
        APPSTATE.gearB!.renderMode = "conjugateGrabbed";
      } else if (APPSTATE.isDragging) {
        APPSTATE.isDragging = false;
        APPSTATE.gearsNeedRegen = true;
      }
    }
  });
};

const resizeAllUIForNewAspectRatio = () => {
  const { previewTabWindow, threeCanvas, exportEditPanel } = APPSTATE;
  if (!previewTabWindow) {
    console.error("pitch curve gallery PreviewContainer not defined");
    return;
  }
  if (!threeCanvas) {
    console.error("three canvas not defined");
    return;
  }
  if (!exportEditPanel) {
    console.error("export edit panel not defined");
    return;
  }
  const windowWidth = window.innerWidth;
  const windowHeight = window.innerHeight;
  const curveGalleryHeight = windowHeight;
  const curveGalleryWidth = 0.5 * windowHeight;
  previewTabWindow.resize(curveGalleryWidth, curveGalleryHeight);
  const gearCanvasWidth = windowWidth - curveGalleryWidth;
  const gearCanvasHeight = (windowHeight * 3) / 4;
  resizeGearCanvas(gearCanvasWidth, gearCanvasHeight);
  const threeCanvasWidth = windowWidth * 0.75;
  const threeeCanvasHeight = windowHeight;
  threeCanvas.resize(threeCanvasWidth, threeeCanvasHeight);
  exportEditPanel.resize(windowWidth - threeCanvasWidth, windowHeight);
};

const resizeGearCanvas = (w: number, h: number) => {
  const { canvas, context } = APPSTATE;
  if (!canvas || !context) throw Error;
  context.restore();
  // actual canvas width/height in "css pixels"
  //const WIDTH = window.innerWidth * 0.7; // 800;
  //const HEIGHT = window.innerHeight * 0.7; // 600;
  const pixelRatio = Math.min(window.devicePixelRatio, 2); // unblurring - higher pixelRatio means sharper images
  canvas.width = w * pixelRatio;
  canvas.height = h * pixelRatio;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.scale(pixelRatio, pixelRatio);
  context.translate(w / 2, h / 2);
  context.scale(1, -1);
  // the below is likely not the best solution for responsive design lol, needs to be reworked with more rigor
  const trueHeight = Math.abs(
    clientPositionToCanvasPosition({
      x: 0,
      y: canvas.getBoundingClientRect().top,
    }).y -
      clientPositionToCanvasPosition({
        x: 0,
        y: canvas.getBoundingClientRect().bottom,
      }).y,
  );
  const scaleFactor = trueHeight / (600 * pixelRatio);
  context.scale(scaleFactor, scaleFactor);
  context.save();
};

const bootHTMLCanvases = () => {
  const { mainModeDiv } = APPSTATE;
  document.body.append(mainModeDiv);
  const leftPanel = document.createElement("div");
  const canvas = document.createElement("canvas");
  canvas.id = "main-canvas";
  canvas.style.border = "solid lightgrey";
  canvas.style.boxSizing = "border-box";
  leftPanel.append(canvas);
  mainModeDiv.append(leftPanel);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not get 2D context");
  APPSTATE.canvas = canvas;
  APPSTATE.context = context;
  // boot preview tabs
  const previewContainer = createPreviewContainer(previewTabs);
  previewContainer.element.id = "pitch-curve-gallery-div";
  mainModeDiv.append(previewContainer.element);
  mainModeDiv.style.display = "flex";
  //const previewHeight = window.innerHeight * 0.3;
  //previewContainer.resize(previewHeight / 2, previewHeight);

  APPSTATE.previewTabWindow = previewContainer;

  previewContainer.rerender();

  const gearEditPanel = createGearEditPanel();
  gearEditPanel.setApplyButtonFunction(() => {
    const gearGenParams = APPSTATE.gearGenParams;
    gearGenParams.numTeeth = gearEditPanel.getToothCount();
    gearGenParams.pressureAngle =
      (gearEditPanel.getPressureAngle() * Math.PI) / 180;
    regenerateGears();
  });
  leftPanel.append(gearEditPanel.rootElement);

  const { modeSwitchPanel } = APPSTATE;
  document.body.append(modeSwitchPanel.root);
  modeSwitchPanel.bindResizeObserver(leftPanel);
  modeSwitchPanel.root.style.zIndex = "1";

  //mainModeDiv.style.display = "none";

  const threeCanvas = createThreeWindow();
  threeCanvas.element.style.display = "none";
  APPSTATE.threeCanvas = threeCanvas;
  threeCanvas.element.style.top = "0";
  threeCanvas.element.style.left = "0";

  threeCanvas.setRenderLoopMediator((timeMs) => {
    const continueLoop = modeSwitchPanel.getGearMode() === "export";
    if (continueLoop) {
      const timeSeconds = timeMs ? timeMs / 1000 : 0;
      if (!APPSTATE.gearA || !APPSTATE.gearB)
        throw Error("gears not defined problem");
      APPSTATE.selectedGearForcedAngle = timeSeconds * 0.3; // disturbing, but fuck it at this point
      APPSTATE.gearA.setDirection(APPSTATE.selectedGearForcedAngle);
      const zAxis: Vector3 = new Vector3(0, 0, 1);
      threeCanvas.meshes[0].setRotationFromAxisAngle(
        zAxis,
        APPSTATE.gearA.orientation.rotation,
      );
      threeCanvas.meshes[1].setRotationFromAxisAngle(
        zAxis,
        APPSTATE.gearB.orientation.rotation,
      );
    } else {
      threeCanvas.element.style.display = "none";
      mainModeDiv.style.display = "flex";
      resizeAllUIForNewAspectRatio();
      requestAnimationFrame(animate); // restart the main animation loop
    }
    return continueLoop;
  });

  modeSwitchPanel.bindResizeObserver(threeCanvas.element);

  const exportEditPanel = createExportEditPanel(threeCanvas);
  APPSTATE.exportEditPanel = exportEditPanel;
  //exportEditPanel.root.style.position = "absolute";
  //exportEditPanel.root.style.zIndex = "1";
  const exportModeDiv = document.createElement("div");
  exportModeDiv.style.display = "flex";
  document.body.append(exportModeDiv);
  exportModeDiv.append(threeCanvas.element);
  exportModeDiv.append(exportEditPanel.root);

  resizeAllUIForNewAspectRatio();
};

const bootUI = () => {
  // pitch curve box below:
  //const pitchCurveInput = APPSTATE.UI.pitchCurveInput;
  //document.body.append(pitchCurveInput.element);
};

const centerGears = () => {
  if (!APPSTATE.gearA || !APPSTATE.gearB) return;
  const centerA = APPSTATE.gearA.getCenter();
  const centerB = APPSTATE.gearB.getCenter();
  const midX = (centerA.x + centerB.x) / 2;
  APPSTATE.gearA.setCenter({ x: centerA.x - midX, y: centerA.y });
  APPSTATE.gearB.setCenter({ x: centerB.x - midX, y: centerB.y });
  APPSTATE.gearA.setDirection(0);
  //fitGearsToWindow();
};

/*const fitGearsToWindow = () => {
  const { context, canvas, gearA } = APPSTATE;
  if (!context || !canvas || !gearA) return;
  const avgRadius = gearA.pitchCurve.averageRadius;
  const scaleFactor = 800 / canvas.width; //200 / avgRadius;
  context.restore();
  context.save();
  context.scale(scaleFactor, scaleFactor);
};*/

const bootGears = () => {
  const selectedPresetGearIndex = APPSTATE.previewTabWindow?.getSelectedIndex();
  if (selectedPresetGearIndex === undefined) return;
  const polarParam =
    APPSTATE.previewTabWindow?.tabs[selectedPresetGearIndex]
      .polarParamaterization;
  if (!polarParam) return;
  APPSTATE.gearGenParams.polarParamaterization = polarParam;
  regenerateGears();
  /*APPSTATE.threeCanvas!.addPolygon(
    APPSTATE.polygonGearA,
    //[APPSTATE.gearA.centerBore],
    10,
  );
  APPSTATE.threeCanvas!.addPolygon(APPSTATE.polygonGearB, 10);*/
  //toggleGearMode("edit");
  //cancelDragOperation();
};

export const mainImport = () => {
  bootEventListeners();
  bootHTMLCanvases();
  bootUI();
  bootGears();
  /*APPSTATE.threeCanvas!.addPolygon(
    APPSTATE.polygonGearA,
    //[APPSTATE.gearA.centerBore],
    10,
  );*/
  const { canvas, context } = APPSTATE;
  if (!canvas || !context || !APPSTATE.gearA || !APPSTATE.gearB) throw Error;
  draw(0);
};

const drawSimulateMode = (timeMs: number) => {
  const timeSeconds = timeMs / 1000;
  const { canvas, context } = APPSTATE;
  if (
    !context ||
    !canvas ||
    !APPSTATE.gearA ||
    !APPSTATE.gearB ||
    !APPSTATE.polygonGearA ||
    !APPSTATE.polygonGearB
  )
    throw Error;
  const [WIDTH, HEIGHT] = [canvas.width, canvas.height];
  // clear canvas by drawing a big rect over everything
  context.fillStyle = "#eee";
  context.fillRect(-canvas?.width / 2, -HEIGHT / 2, WIDTH, HEIGHT);

  context.strokeStyle = "#000";
  context.lineWidth = 2;

  APPSTATE.selectedGearForcedAngle = timeSeconds * 0.3; // disturbing, but fuck it at this point
  APPSTATE.gearA.setDirection(APPSTATE.selectedGearForcedAngle);
  context.fillStyle = "pink";
  drawClosedPolygonWithHoles(
    context,
    APPSTATE.polygonGearA,
    APPSTATE.gearA.orientation,
  );
  drawClosedPolygonWithHoles(
    context,
    APPSTATE.polygonGearB,
    APPSTATE.gearB.orientation,
  );
};

// this is going to be an extremely distrurbing strategy,
// but i think it is best to make the conjugate gear into a non-conjugate and mirror everything
// when the conjugate gear needs to be edited
// probably though i just want to forget about this lol just gonna disable the possibility to select gear B
const selectPitchCurve = () => {};

const mutatePitchCurve = (
  isFidelic: boolean,
): undefined | { newSelectedPolars: PolarVector[] } => {
  const mousePosition = clientPositionToCanvasPosition(
    APPSTATE.mouseClientPosition,
  );
  const gearA = APPSTATE.selectedGear;
  const gearB = APPSTATE.selectedGearConjugate;
  const { selectedIndex, selectedNormalLine } = APPSTATE;
  if (!gearA || !gearB || !selectedIndex || !selectedNormalLine) return;
  const curveA = isFidelic
    ? gearA.pitchCurve.fidelicDiscreteLoop
    : gearA.pitchCurve.renderedDiscreteLoop;
  const originalVector = toWorld(selectedNormalLine.v0, gearA.orientation);
  const originalV1 = toWorld(selectedNormalLine.v1, gearA.orientation);
  const normalVector = setMagnitude(sub(originalV1, originalVector), 1);
  const tangentVector = setMagnitude(perp(normalVector), 1);
  const normalDistance = dot(normalVector, sub(mousePosition, originalVector));
  const tangentDistance = Math.abs(
    dot(tangentVector, sub(mousePosition, originalVector)),
  );
  const stretch = normalDistance;
  const numVertices = curveA.vertices.length;
  const numUnfidelicVertices =
    gearA.pitchCurve.renderedDiscreteLoop.vertices.length;
  const fidelityConversionRatio = numVertices / numUnfidelicVertices;
  const selectedFidelicIndex = Math.floor(
    selectedIndex * fidelityConversionRatio,
  );
  //const avgRadius = gearA.pitchCurve.averageRadius;
  const TAU = 2 * Math.PI;
  const minRatio = 2; // the pullyouty cannot be too pointy
  const minBwdRatio = 4;
  const magSign = gearA.isConjugate ? 1 : -1; // this is very dumb, hopefully it doesn't lead to any nightmare bugs
  const minRat = magSign * normalDistance > 0 ? minRatio : minBwdRatio;
  let falloffSpan = tangentDistance;
  falloffSpan = Math.floor(
    Math.max(Math.abs(minRat * stretch), Math.abs(falloffSpan)) / TAU,
  );
  falloffSpan =
    fidelityConversionRatio * Math.min(falloffSpan, 0.5 * numVertices);
  for (let i = -numVertices / 2; i < numVertices / 2; i++) {
    const index =
      (((i + selectedFidelicIndex) % numVertices) + numVertices) % numVertices;
    const p = curveA.polarVectors[index];
    const curveEditParam = i;
    const mag =
      p.mag + magSign * pitchEditFalloff(curveEditParam, falloffSpan, stretch);
    curveA.vertices[index] = polarToVertex({ mag, angle: p.angle });
  }
  const newPolarsA = curveA.vertices.map(vertexToPolar);
  return { newSelectedPolars: newPolarsA };
};

const dragPitchCurve = (mousePosition: Vector2d) => {
  const newPolarsA = mutatePitchCurve(false)?.newSelectedPolars;
  const gearB = APPSTATE.selectedGearConjugate;
  const gearA = APPSTATE.selectedGear;
  if (!newPolarsA || !gearB || !gearA) return;
  const L = findConjCenterDistByPolarArray(newPolarsA);
  const { polarArrayB, alphaArray, betaArray } = findConjPitchCurveByPolarArray(
    newPolarsA,
    L,
  );
  const conjSign = gearB.isConjugate ? 1 : -1;
  gearB.pitchCurve.renderedDiscreteLoop.vertices =
    polarArrayB.map(polarToVertex);
  gearB.orientation.center = add(gearA.orientation.center, {
    x: conjSign * L,
    y: 0,
  });
  // highly disturbing but fuck it. we temporarily sub in the new angle syncs to position the gears for renduring during a drag
  const rememberA = gearA.pitchCurve.angleSyncMap;
  const rememberB = gearB.pitchCurve.angleSyncMap;
  gearB.pitchCurve.angleSyncMap = betaArray;
  gearA.pitchCurve.angleSyncMap = alphaArray;
  gearA.setDirection(APPSTATE.selectedGearForcedAngle);
  gearA.pitchCurve.angleSyncMap = rememberA;
  gearB.pitchCurve.angleSyncMap = rememberB;
};

const regenerateGears = () => {
  const {
    normalizeSize,
    numTeeth,
    polarParamaterization,
    fidelity,
    renderFidelity,
    desiredAxleDistance,
    pressureAngle,
  } = APPSTATE.gearGenParams;
  try {
    APPSTATE.gearA = createGearFromPolarParam(
      normalizePolarParam(normalizeSize, polarParamaterization),
      pressureAngle,
      numTeeth,
      desiredAxleDistance,
      fidelity,
      renderFidelity,
    );
    APPSTATE.gearB = createConjugateGear(APPSTATE.gearA);
    centerGears();
    APPSTATE.gearA.setDirection(APPSTATE.selectedGearForcedAngle);
    APPSTATE.polygonGearA = compileGearToPolygon(APPSTATE.gearA);
    APPSTATE.polygonGearB = compileGearToPolygon(APPSTATE.gearB);
  } catch {
    console.log("Uh oh, your gears are fucked now");
  }
};

const finishDraggingPitchCurve = (mousePosition: Vector2d) => {
  const newPolarsA = mutatePitchCurve(true)?.newSelectedPolars;
  if (!newPolarsA) return;
  const newPolarParamA: PolarParamaterization =
    discretePolarArrayToPolarParameterization(newPolarsA);
  APPSTATE.gearGenParams.polarParamaterization = newPolarParamA;
  regenerateGears();
};

const drawEditMode = (timeMs: number) => {
  const { canvas, context } = APPSTATE;
  if (!context || !canvas || !APPSTATE.gearA || !APPSTATE.gearB) throw Error;
  const [WIDTH, HEIGHT] = [canvas.width, canvas.height];
  /*context.restore();
  context.save();
  const trueHeight = Math.abs(
    clientPositionToCanvasPosition({
      x: 0,
      y: canvas.getBoundingClientRect().top,
    }).y -
      clientPositionToCanvasPosition({
        x: 0,
        y: canvas.getBoundingClientRect().bottom,
      }).y,
  );
  const scaleFactor = 400 / trueHeight;
  context.scale(scaleFactor, scaleFactor);*/
  // clear canvas by drawing a big rect over everything
  context.fillStyle = "#eee";
  const bgW = WIDTH * 10;
  const bgH = HEIGHT * 10;
  context.fillRect(-bgW / 2, -bgH / 2, bgW, bgH);

  context.strokeStyle = "#000";
  context.lineWidth = 2;
  if (APPSTATE.isDragging) {
    dragPitchCurve(APPSTATE.mouseClientPosition);
  } else if (APPSTATE.gearsNeedRegen) {
    finishDraggingPitchCurve(APPSTATE.mouseClientPosition);
    APPSTATE.gearsNeedRegen = false;
  } else {
    listenForLoopIntersection(APPSTATE.mouseClientPosition);
  }
  if (APPSTATE.selectedGear !== undefined) APPSTATE.gearA.renderMode = "hover";
  else {
    APPSTATE.gearA.renderMode = "default";
    APPSTATE.gearB.renderMode = "default";
  }
  if (APPSTATE.isDragging && APPSTATE.selectedGear !== undefined) {
    drawSelectGear(context, APPSTATE.selectedGear, APPSTATE.selectedIndex!);
  } else {
    drawGear(context, APPSTATE.gearA);
  }
  drawGear(context, APPSTATE.gearB);
};

function draw(timeMs: number) {
  const gearMode = APPSTATE.modeSwitchPanel.getGearMode();
  if (gearMode === "simulate") {
    drawSimulateMode(timeMs);
  } else if (gearMode === "edit") {
    drawEditMode(timeMs);
  }
}

// runs ~60fps

function animate(timeMs: number) {
  const {
    modeSwitchPanel,
    mainModeDiv,
    threeCanvas,
    polygonGearA,
    polygonGearB,
    gearA,
    gearB,
  } = APPSTATE;
  if (!threeCanvas) throw error("no three canvas");
  if (!polygonGearA || !polygonGearB || !gearA || !gearB)
    throw error("gear missing");
  const gearMode = modeSwitchPanel.getGearMode();
  if (gearMode === "edit" || gearMode === "simulate") {
    draw(timeMs);
    requestAnimationFrame(animate);
  } else {
    mainModeDiv.style.display = "none";
    const scaleFactor = gearA.desiredAxleDistance / gearA.axleDistance;
    const posA = scale(gearA.getCenter(), scaleFactor);
    const posB = scale(gearB.getCenter(), scaleFactor);
    threeCanvas.addPolygon(polygonGearA, scaleFactor, 10, posA, 0x14b8a6);
    threeCanvas.addPolygon(polygonGearB, scaleFactor, 10, posB);
    threeCanvas.startRenderLoop();
  }
}

requestAnimationFrame(animate);
