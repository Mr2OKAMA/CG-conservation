/**
 * main.js
 * シーン初期化・ライティング・OrbitControls・カメラプリセット・
 * アニメーションループ・UI結線を行うエントリポイント。
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { DiaphragmGauge } from "./models/diaphragmGauge.js?v=2";
import { ScenarioSimulator } from "./simulation/scenarios.js?v=2";

// ---------------------------------------------------------------------
// レンダラー / シーン / カメラ
// ---------------------------------------------------------------------
const canvas = document.getElementById("app-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x11141a);
scene.fog = new THREE.Fog(0x11141a, 6, 16);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.05,
  100
);
camera.position.set(-3.8, 1.4, 3.8);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, -0.1, 0);
controls.minDistance = 1.2;
controls.maxDistance = 10;

// ---------------------------------------------------------------------
// ライティング
// ---------------------------------------------------------------------
scene.add(new THREE.AmbientLight(0xffffff, 0.55));

const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
keyLight.position.set(3, 4, 2);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x8ab4ff, 0.4);
fillLight.position.set(-3, 2, -2);
scene.add(fillLight);

const rimLight = new THREE.PointLight(0x35d1c1, 0.6, 10);
rimLight.position.set(0, 1.5, -2);
scene.add(rimLight);

// 床（反射的な演出用のグリッド）
const grid = new THREE.GridHelper(10, 20, 0x2a2f36, 0x1a1e24);
grid.position.y = -1.9;
scene.add(grid);

// ---------------------------------------------------------------------
// 断面カット用クリッピング平面（x < 0 側を切除）
// ---------------------------------------------------------------------
const clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.0);

// ---------------------------------------------------------------------
// ゲージモデル（通常1台 / 経年劣化シナリオでは2台比較）
// ---------------------------------------------------------------------
const gaugePrimary = new DiaphragmGauge(clipPlane);
scene.add(gaugePrimary.group);

const gaugeSecondary = new DiaphragmGauge(clipPlane);
gaugeSecondary.group.visible = false;
scene.add(gaugeSecondary.group);

const simPrimary = new ScenarioSimulator(); // 点検なし側 / 通常シナリオ共通
const simSecondary = new ScenarioSimulator(); // 経年劣化比較の「点検あり」側

// ---------------------------------------------------------------------
// UI要素参照
// ---------------------------------------------------------------------
const hudRoot = document.getElementById("hud-root");
const btnRecordMode = document.getElementById("btn-record-mode");
const scenarioButtons = Array.from(document.querySelectorAll(".scenario-btn"));
const viewModeButtons = Array.from(document.querySelectorAll(".viewmode-btn"));
const camButtons = Array.from(document.querySelectorAll(".cam-btn"));
const pressureSlider = document.getElementById("pressure-slider");
const pressureValueLabel = document.getElementById("pressure-value");
const timescaleSelect = document.getElementById("timescale-select");
const agingControls = document.getElementById("aging-controls");
const agingDaysSlider = document.getElementById("aging-days");
const agingDaysValueLabel = document.getElementById("aging-days-value");
const agingInspectedCheckbox = document.getElementById("aging-inspected");
const btnAgingPlay = document.getElementById("btn-aging-play");

const panelLeft = document.getElementById("panel-left");
const panelRight = document.getElementById("panel-right");
const panelBackdrop = document.getElementById("panel-backdrop");
const btnToggleLeft = document.getElementById("btn-toggle-left");
const btnToggleRight = document.getElementById("btn-toggle-right");
const btnCloseLeft = document.getElementById("btn-close-left");
const btnCloseRight = document.getElementById("btn-close-right");

const statusReal = document.getElementById("status-real");
const statusIndicated = document.getElementById("status-indicated");
const statusError = document.getElementById("status-error");
const statusJudgment = document.getElementById("status-judgment");

// ---------------------------------------------------------------------
// アプリケーション状態
// ---------------------------------------------------------------------
const appState = {
  scenario: "normal",
  viewMode: "internal",
  linePressure: 0.5,
  timeScale: 1,
  agingDays: 0,
  agingInspected: true,
  agingAutoPlay: false,
};

function setActiveButton(buttons, matchFn) {
  buttons.forEach((b) => b.classList.toggle("active", matchFn(b)));
}

// --- モバイル用スライドパネル（☰設定 / 📷カメラ） ---
function closePanels() {
  panelLeft.classList.remove("open");
  panelRight.classList.remove("open");
  panelBackdrop.classList.remove("visible");
}
btnToggleLeft.addEventListener("click", () => {
  panelLeft.classList.add("open");
  panelRight.classList.remove("open");
  panelBackdrop.classList.add("visible");
});
btnToggleRight.addEventListener("click", () => {
  panelRight.classList.add("open");
  panelLeft.classList.remove("open");
  panelBackdrop.classList.add("visible");
});
btnCloseLeft.addEventListener("click", closePanels);
btnCloseRight.addEventListener("click", closePanels);
panelBackdrop.addEventListener("click", closePanels);

// --- 表示モード切替（内部構造／外観） ---
viewModeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    appState.viewMode = btn.dataset.viewmode;
    setActiveButton(viewModeButtons, (b) => b === btn);
    gaugePrimary.setViewMode(appState.viewMode);
    gaugeSecondary.setViewMode(appState.viewMode);
    closePanels();
  });
});

// --- シナリオ切替 ---
scenarioButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    appState.scenario = btn.dataset.scenario;
    setActiveButton(scenarioButtons, (b) => b === btn);
    agingControls.classList.toggle("hidden", appState.scenario !== "aging");
    gaugeSecondary.group.visible = appState.scenario === "aging";
    gaugePrimary.group.position.x = appState.scenario === "aging" ? -0.9 : 0;
    simPrimary.reset();
    simSecondary.reset();
    closePanels();
  });
});

// --- ライン圧力スライダー ---
pressureSlider.addEventListener("input", () => {
  appState.linePressure = parseFloat(pressureSlider.value);
  pressureValueLabel.textContent = appState.linePressure.toFixed(2);
});
pressureValueLabel.textContent = appState.linePressure.toFixed(2);

// --- 再生速度 ---
timescaleSelect.addEventListener("change", () => {
  appState.timeScale = parseFloat(timescaleSelect.value);
});

// --- 経年劣化コントロール ---
agingDaysSlider.addEventListener("input", () => {
  appState.agingDays = parseFloat(agingDaysSlider.value);
  agingDaysValueLabel.textContent = appState.agingDays.toFixed(0);
});
agingInspectedCheckbox.addEventListener("change", () => {
  appState.agingInspected = agingInspectedCheckbox.checked;
});
btnAgingPlay.addEventListener("click", () => {
  appState.agingAutoPlay = !appState.agingAutoPlay;
  btnAgingPlay.textContent = appState.agingAutoPlay ? "⏸ 一時停止" : "▶ 自動進行再生";
});

// --- 撮影モード（HUD非表示） ---
btnRecordMode.addEventListener("click", () => {
  hudRoot.classList.toggle("hidden-ui");
});
window.addEventListener("keydown", (e) => {
  if (e.key === "h" || e.key === "H") {
    hudRoot.classList.toggle("hidden-ui");
  }
});

// ---------------------------------------------------------------------
// カメラプリセット
// ---------------------------------------------------------------------
const CAMERA_PRESETS = {
  overview: { pos: new THREE.Vector3(-3.8, 1.4, 3.8), target: new THREE.Vector3(0, -0.1, 0) },
  diaphragm: { pos: new THREE.Vector3(-1.1, -0.9, 1.1), target: new THREE.Vector3(0, -1.1, 0) },
  mechanism: { pos: new THREE.Vector3(-1.4, 1.0, 1.1), target: new THREE.Vector3(0.1, 0.9, 0.1) },
  dial: { pos: new THREE.Vector3(0.1, 0.95, 2.0), target: new THREE.Vector3(0.1, 0.95, 0.4) },
};

let cameraTween = null;
function flyCameraTo(preset) {
  const from = {
    pos: camera.position.clone(),
    target: controls.target.clone(),
  };
  const to = CAMERA_PRESETS[preset];
  cameraTween = { from, to, t: 0, duration: 1.1 };
}

camButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    setActiveButton(camButtons, (b) => b === btn);
    flyCameraTo(btn.dataset.cam);
    closePanels();
  });
});

function updateCameraTween(dt) {
  if (!cameraTween) return;
  cameraTween.t += dt;
  const k = Math.min(1, cameraTween.t / cameraTween.duration);
  const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // easeInOutQuad
  camera.position.lerpVectors(cameraTween.from.pos, cameraTween.to.pos, ease);
  controls.target.lerpVectors(cameraTween.from.target, cameraTween.to.target, ease);
  if (k >= 1) cameraTween = null;
}

// ---------------------------------------------------------------------
// ステータス表示の更新
// ---------------------------------------------------------------------
function setStatusClass(el, judgment) {
  el.classList.remove("ok", "warn", "danger");
  if (judgment === "正常") el.classList.add("ok");
  else if (judgment === "要注意") el.classList.add("warn");
  else el.classList.add("danger");
}

function updateStatusPanel(state) {
  statusReal.textContent = `${state.real.toFixed(2)} MPa`;
  statusIndicated.textContent = `${state.indicated.toFixed(2)} MPa`;
  statusError.textContent = `${state.error >= 0 ? "+" : ""}${state.error.toFixed(2)} MPa`;
  statusJudgment.textContent = state.judgment;
  setStatusClass(statusJudgment, state.judgment);
  setStatusClass(statusError, state.judgment);
}

// ---------------------------------------------------------------------
// アニメーションループ
// ---------------------------------------------------------------------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, clock.getDelta());
  const dt = rawDt * appState.timeScale;

  if (appState.scenario === "aging" && appState.agingAutoPlay) {
    appState.agingDays = Math.min(1800, appState.agingDays + dt * 60);
    agingDaysSlider.value = appState.agingDays;
    agingDaysValueLabel.textContent = appState.agingDays.toFixed(0);
  }

  if (appState.scenario === "aging") {
    const stateLeft = simPrimary.step(dt, {
      scenario: "aging",
      linePressure: appState.linePressure,
      agingDays: appState.agingDays,
      inspected: false,
    });
    const stateRight = simSecondary.step(dt, {
      scenario: "aging",
      linePressure: appState.linePressure,
      agingDays: appState.agingDays,
      inspected: true,
    });
    gaugePrimary.update(dt, stateLeft);
    gaugeSecondary.update(dt, stateRight);
    gaugeSecondary.group.position.x = 0.9;
    updateStatusPanel(appState.agingInspected ? stateRight : stateLeft);
  } else {
    const state = simPrimary.step(dt, {
      scenario: appState.scenario,
      linePressure: appState.linePressure,
    });
    gaugePrimary.update(dt, state);
    updateStatusPanel(state);
  }

  updateCameraTween(rawDt);
  controls.update();
  renderer.render(scene, camera);
}

animate();

// ---------------------------------------------------------------------
// リサイズ対応
// ---------------------------------------------------------------------
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
