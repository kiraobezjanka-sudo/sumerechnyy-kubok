import { createGame, isOnRoad, WORLD, RACE_LENGTH } from "./game-core.js";

const canvas = document.querySelector("#gameCanvas");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const ui = {
  overlay: document.querySelector("#overlay"),
  overlayTitle: document.querySelector("#overlayTitle"),
  overlayText: document.querySelector("#overlayText"),
  primary: document.querySelector("#primaryButton"),
  pause: document.querySelector("#pauseButton"),
  restart: document.querySelector("#restartButton"),
  sound: document.querySelector("#soundButton"),
  countdown: document.querySelector("#countdown"),
  toast: document.querySelector("#toast"),
  lap: document.querySelector("#lapValue"),
  place: document.querySelector("#placeValue"),
  speed: document.querySelector("#speedValue"),
  time: document.querySelector("#timeValue"),
};

const game = createGame();
const input = { forward: false, backward: false, left: false, right: false, pointer: { active: false, x: 0, y: 0 } };
const keyMap = new Map([
  ["KeyW", "forward"], ["ArrowUp", "forward"], ["KeyS", "backward"], ["ArrowDown", "backward"],
  ["KeyA", "left"], ["ArrowLeft", "left"], ["KeyD", "right"], ["ArrowRight", "right"],
]);

let lastTime = performance.now();
let soundOn = false;
let audioContext = null;
let lastLap = 1;
let toastTimer = 0;

const scenery = Array.from({ length: 76 }, (_, index) => {
  const angle = index * 2.399;
  const radius = index % 2 ? 278 + (index * 37) % 170 : 44 + (index * 53) % 130;
  return {
    x: WORLD.cx + Math.cos(angle) * radius * 1.45,
    y: WORLD.cy + Math.sin(angle) * radius * 0.82,
    kind: index % 7 === 0 ? "mushroom" : "tree",
  };
}).filter((item) => !isOnRoad(item.x, item.y));

function logicalPointer(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * WORLD.width / rect.width, y: (event.clientY - rect.top) * WORLD.height / rect.height };
}

function setPointer(event, active) {
  const point = logicalPointer(event);
  input.pointer = { active, ...point };
}

canvas.addEventListener("pointerdown", (event) => {
  if (game.snapshot().status !== "running") return;
  canvas.setPointerCapture(event.pointerId);
  setPointer(event, true);
});
canvas.addEventListener("pointermove", (event) => { if (input.pointer.active) setPointer(event, true); });
canvas.addEventListener("pointerup", () => { input.pointer.active = false; });
canvas.addEventListener("pointercancel", () => { input.pointer.active = false; });

window.addEventListener("keydown", (event) => {
  if (keyMap.has(event.code)) {
    event.preventDefault();
    input[keyMap.get(event.code)] = true;
  }
  if (event.code === "Escape" && !event.repeat) togglePause();
  if (event.code === "KeyR" && !event.repeat) restartRace();
});
window.addEventListener("keyup", (event) => {
  if (keyMap.has(event.code)) {
    event.preventDefault();
    input[keyMap.get(event.code)] = false;
  }
});
window.addEventListener("blur", () => {
  Object.assign(input, { forward: false, backward: false, left: false, right: false });
  input.pointer.active = false;
  if (game.snapshot().status === "running") pauseRace();
});

ui.primary.addEventListener("click", () => {
  const status = game.snapshot().status;
  if (status === "paused") game.resume();
  else if (status === "idle") game.start();
  else game.restart();
  ui.overlay.hidden = true;
  lastTime = performance.now();
  beep(420, 0.06);
});
ui.pause.addEventListener("click", togglePause);
ui.restart.addEventListener("click", restartRace);
ui.sound.addEventListener("click", () => {
  soundOn = !soundOn;
  ui.sound.setAttribute("aria-pressed", String(soundOn));
  ui.sound.textContent = soundOn ? "♫" : "♪";
  if (soundOn) beep(620, 0.08);
});

function restartRace() {
  game.restart();
  ui.overlay.hidden = true;
  lastLap = 1;
  lastTime = performance.now();
  beep(360, 0.06);
}

function pauseRace() {
  if (!game.pause()) return;
  showOverlay("Пауза", "Ночная трасса замерла. Продолжишь с того же места.", "Продолжить");
}

function togglePause() {
  const status = game.snapshot().status;
  if (status === "running") pauseRace();
  else if (status === "paused") {
    game.resume();
    ui.overlay.hidden = true;
    lastTime = performance.now();
  }
}

function showOverlay(title, text, button) {
  ui.overlayTitle.textContent = title;
  ui.overlayText.textContent = text;
  ui.primary.textContent = button;
  ui.overlay.hidden = false;
  requestAnimationFrame(() => ui.primary.focus());
}

function beep(frequency, duration) {
  if (!soundOn) return;
  audioContext ??= new AudioContext();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "square";
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.035, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function showToast(text) {
  ui.toast.textContent = text;
  ui.toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove("visible"), 1300);
}

function drawPixel(x, y, color, size = 4) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x / size) * size, Math.round(y / size) * size, size, size);
}

function drawBackground(time) {
  ctx.fillStyle = "#10172c";
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = "#14233a";
  ctx.beginPath();
  ctx.ellipse(WORLD.cx, WORLD.cy, 455, 275, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const item of scenery) {
    if (item.kind === "tree") {
      ctx.fillStyle = "#080d1b"; ctx.fillRect(item.x - 7, item.y - 13, 14, 22);
      ctx.fillStyle = "#21334a"; ctx.fillRect(item.x - 11, item.y - 18, 22, 8);
      ctx.fillStyle = "#2c4151"; ctx.fillRect(item.x - 6, item.y - 23, 12, 7);
    } else {
      const glow = 0.55 + Math.sin(time * 2 + item.x) * 0.25;
      ctx.fillStyle = `rgba(116,224,189,${glow * 0.18})`;
      ctx.fillRect(item.x - 9, item.y - 9, 18, 18);
      drawPixel(item.x, item.y, "#74e0bd", 4);
      drawPixel(item.x + 4, item.y - 4, "#d9fff0", 3);
    }
  }
}

function drawTrack() {
  ctx.fillStyle = "#252943";
  ctx.beginPath(); ctx.ellipse(WORLD.cx, WORLD.cy, 448, 258, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#101b31";
  ctx.beginPath(); ctx.ellipse(WORLD.cx, WORLD.cy, 232, 112, 0, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = "#4d526d"; ctx.lineWidth = 5; ctx.setLineDash([16, 14]);
  ctx.beginPath(); ctx.ellipse(WORLD.cx, WORLD.cy, WORLD.rx, WORLD.ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#171a2f"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(WORLD.cx, WORLD.cy, 448, 258, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(WORLD.cx, WORLD.cy, 232, 112, 0, 0, Math.PI * 2); ctx.stroke();

  const cell = 10;
  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 ? "#ebe3d1" : "#171a2d";
      ctx.fillRect(WORLD.cx - 10 + col * cell, 42 + row * cell, cell, cell);
    }
  }

  ctx.fillStyle = "#f5cf76";
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    ctx.fillRect(WORLD.cx + Math.cos(a) * 280 - 2, WORLD.cy + Math.sin(a) * 145 - 2, 4, 4);
  }
}

function drawCar(car, color, name, isPlayer) {
  ctx.save();
  ctx.translate(Math.round(car.x), Math.round(car.y));
  ctx.rotate(car.angle);
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(-17, -9, 36, 22);
  ctx.fillStyle = "#070914"; ctx.fillRect(-13, -15, 8, 5); ctx.fillRect(7, -15, 8, 5); ctx.fillRect(-13, 11, 8, 5); ctx.fillRect(7, 11, 8, 5);
  ctx.fillStyle = color; ctx.fillRect(-18, -11, 36, 22); ctx.fillRect(-11, -15, 18, 30);
  ctx.fillStyle = isPlayer ? "#17383a" : "#512538"; ctx.fillRect(-5, -11, 11, 22);
  ctx.fillStyle = "#f7e9a5"; ctx.fillRect(12, -8, 6, 5); ctx.fillRect(12, 4, 6, 5);
  ctx.fillStyle = "#14172b"; ctx.fillRect(14, -5, 2, 2); ctx.fillRect(14, 6, 2, 2);
  ctx.restore();

  ctx.fillStyle = "rgba(9,11,24,.78)"; ctx.fillRect(car.x - 23, car.y - 34, 46, 13);
  ctx.fillStyle = "#f5e9d5"; ctx.font = "bold 9px 'Courier New'"; ctx.textAlign = "center"; ctx.fillText(name, car.x, car.y - 24);
}

function drawFog(time) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shift = reduced ? 0 : (time * 7) % 160;
  ctx.fillStyle = "rgba(191,204,229,.035)";
  for (let x = -160; x < WORLD.width + 160; x += 160) {
    ctx.fillRect(x + shift, 74 + (x % 3) * 82, 110, 10);
    ctx.fillRect(x - shift * .5, 420 + (x % 4) * 28, 145, 7);
  }
}

function render(state) {
  drawBackground(state.elapsed);
  drawTrack();
  drawCar(state.ai, "#f17e9a", "ЛУНА", false);
  drawCar(state.player, "#74e0bd", "ТЫ", true);
  drawFog(state.elapsed);

  const place = state.status === "idle" ? "—" : state.player.progress >= state.ai.progress ? "1 / 2" : "2 / 2";
  ui.lap.textContent = `${state.player.lap} / 2`;
  ui.place.textContent = place;
  ui.speed.textContent = String(Math.round(Math.abs(state.player.speed)));
  const minutes = Math.floor(state.elapsed / 60).toString().padStart(2, "0");
  const seconds = Math.floor(state.elapsed % 60).toString().padStart(2, "0");
  ui.time.textContent = `${minutes}:${seconds}`;
  ui.pause.disabled = state.status === "idle" || state.status === "won" || state.status === "lost";
  ui.pause.textContent = state.status === "paused" ? "Продолжить" : "Пауза";

  if (state.countdown > 0 && state.status === "running") ui.countdown.textContent = String(Math.ceil(state.countdown));
  else if (state.countdown === 0 && state.elapsed < .45) ui.countdown.textContent = "ВПЕРЁД!";
  else ui.countdown.textContent = "";

  if (state.player.lap > lastLap) {
    lastLap = state.player.lap;
    showToast("Последний круг!");
    beep(760, .1);
  }
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const before = game.snapshot().status;
  const state = game.step(dt, input);
  render(state);

  if (before === "running" && state.status === "won") {
    showOverlay("Ты победила!", `Мята первой пересекла финиш за ${ui.time.textContent}. Луна требует реванш.`, "Ещё заезд");
    beep(880, .18);
  } else if (before === "running" && state.status === "lost") {
    showOverlay("Луна впереди", "Соперница добралась до финиша первой. Попробуй меньше съезжать на траву.", "Взять реванш");
    beep(180, .22);
  }
  requestAnimationFrame(frame);
}

render(game.snapshot());
requestAnimationFrame(frame);
