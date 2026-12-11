import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  DirectionalLight,
  AmbientLight,
  MeshStandardMaterial,
  type ColorRepresentation,
  Mesh,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

import { polygonToExtrudedMesh, type PolygonWithHoles } from "./compileGear";
import type { Vector2d } from "../generate/vector";

export interface ThreeWindow {
  element: HTMLDivElement;
  addPolygon: (
    polygonWithHoles: PolygonWithHoles,
    scaleFactor: number,
    height: number,
    position: Vector2d,
    color?: ColorRepresentation,
  ) => void;
  downloadSTL: (index?: number) => void;
  resize: (w: number, h: number) => void;
  setRenderLoopMediator: (mediator: (timeMs?: number) => boolean) => void;
  startRenderLoop: () => void;
  meshes: Mesh[];
  clearMeshes: () => void;
}

export function createThreeWindow(): ThreeWindow {
  let loopMediator = (timeMs: number = 0) => true;
  const element = document.createElement("div");

  const scene = new Scene();

  const baseDistance = 50;
  const camera = new PerspectiveCamera(75, 600 / 400, 0.1, 5000);
  camera.position.set(0, 0, baseDistance);

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(600, 400);
  element.appendChild(renderer.domElement);

  // Lighting Setup
  const ambientLight = new AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);

  // Front-top-right key light
  const frontLight = new DirectionalLight(0xffffff, 1.5);
  frontLight.position.set(500, 500, 1000);
  scene.add(frontLight);

  // Back-bottom-left fill light (so the back of the gear isn't dark when spun around)
  const backLight = new DirectionalLight(0xffffff, 0.8);
  backLight.position.set(-500, -500, -1000);
  scene.add(backLight);

  // Camera & Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = baseDistance * 0.7; // 700
  controls.maxDistance = baseDistance * 1.3; // 1300

  const meshes: Mesh[] = [];
  function addPolygon(
    polygonWithHoles: PolygonWithHoles,
    scaleFactor: number,
    height: number,
    position: Vector2d,
    color: ColorRepresentation = 0x3b82f6,
  ) {
    const mesh = polygonToExtrudedMesh(polygonWithHoles, scaleFactor, height);
    meshes.push(mesh);
    const { x, y } = position;
    mesh.position.set(x, y, 0);
    scene.add(mesh);
    // Apply shaded material with customizable color
    mesh.material = new MeshStandardMaterial({
      color,
      roughness: 0.35,
      metalness: 0.25,
    });
  }

  const clearMeshes = () => {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
    meshes.length = 0; // empties array
  };

  function animate(timeMs: number) {
    if (loopMediator(timeMs)) {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    } else {
      clearMeshes();
    }
  }

  function downloadSTL(index?: number) {
    const exporter = new STLExporter();
    const stl =
      index != undefined && index < meshes.length
        ? exporter.parse(meshes[index])
        : exporter.parse(scene);
    const blob = new Blob([stl], {
      type: "application/sla",
    });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = "gear.stl";
    link.click();

    URL.revokeObjectURL(url);
  }

  const resize = (w: number, h: number) => {
    // 1. Update camera aspect ratio (assuming a PerspectiveCamera)
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // 2. Resize the WebGLRenderer and handle high-DPI (Retina) screens
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // make the root element have this size info
    element.style.width = `${w}`;
    element.style.height = `${h}`;
  };

  return {
    element,
    addPolygon,
    downloadSTL,
    resize,
    setRenderLoopMediator: (mediator) => {
      loopMediator = mediator;
    },
    startRenderLoop: () => {
      element.style.display = "block";
      animate(0);
    },
    meshes,
    clearMeshes,
  };
}
