export const WORLD = Object.freeze({ width: 960, height: 600, cx: 480, cy: 300, rx: 340, ry: 190 });
export const RACE_LAPS = 2;
export const RACE_LENGTH = Math.PI * 2 * RACE_LAPS;

const START_THETA = -Math.PI / 2;
const PLAYER_MAX_SPEED = 315;
const PLAYER_ACCEL = 235;

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function angleDelta(next, previous) {
  let delta = next - previous;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function isOnRoad(x, y) {
  const q = Math.sqrt(((x - WORLD.cx) / WORLD.rx) ** 2 + ((y - WORLD.cy) / WORLD.ry) ** 2);
  return q >= 0.69 && q <= 1.31;
}

function initialPlayer() {
  return { x: 462, y: 119, angle: 0, speed: 0, progress: 0, lap: 1, previousTheta: START_THETA };
}

function initialAi() {
  return { x: 480, y: 92, angle: 0, speed: 0, progress: 0, lap: 1 };
}

export function resolveFinish(playerProgress, aiProgress, raceLength = RACE_LENGTH) {
  if (playerProgress >= raceLength && playerProgress >= aiProgress) return "won";
  if (aiProgress >= raceLength) return "lost";
  return null;
}

export function createGame(options = {}) {
  const tuning = {
    raceLength: options.raceLength ?? RACE_LENGTH,
    aiAngularSpeed: options.aiAngularSpeed ?? 0.73,
    countdown: options.countdown ?? 3,
  };

  const state = {
    status: "idle",
    player: initialPlayer(),
    ai: initialAi(),
    elapsed: 0,
    countdown: tuning.countdown,
    message: "",
  };

  function resetCars() {
    state.player = initialPlayer();
    state.ai = initialAi();
    state.elapsed = 0;
    state.countdown = tuning.countdown;
    state.message = "";
  }

  function start() {
    if (state.status !== "idle" && state.status !== "won" && state.status !== "lost") return false;
    resetCars();
    state.status = "running";
    return true;
  }

  function restart() {
    resetCars();
    state.status = "running";
    return true;
  }

  function pause() {
    if (state.status !== "running") return false;
    state.status = "paused";
    return true;
  }

  function resume() {
    if (state.status !== "paused") return false;
    state.status = "running";
    return true;
  }

  function updateAi(dt) {
    const wobble = 1 + Math.sin(state.elapsed * 1.7) * 0.045 + Math.sin(state.elapsed * 0.43) * 0.025;
    state.ai.progress += tuning.aiAngularSpeed * wobble * dt;
    const theta = START_THETA + state.ai.progress;
    const lane = 1.09 + Math.sin(state.elapsed * 0.8) * 0.025;
    state.ai.x = WORLD.cx + WORLD.rx * lane * Math.cos(theta);
    state.ai.y = WORLD.cy + WORLD.ry * lane * Math.sin(theta);
    state.ai.angle = Math.atan2(WORLD.ry * lane * Math.cos(theta), -WORLD.rx * lane * Math.sin(theta));
    state.ai.speed = tuning.aiAngularSpeed * 295 * wobble;
    state.ai.lap = clamp(Math.floor(state.ai.progress / (Math.PI * 2)) + 1, 1, RACE_LAPS);
  }

  function updatePlayer(dt, input) {
    const player = state.player;
    let throttle = input.forward ? 1 : input.backward ? -0.72 : 0;
    let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    if (input.pointer?.active) {
      const desired = Math.atan2(input.pointer.y - player.y, input.pointer.x - player.x);
      steer = clamp(angleDelta(desired, player.angle) / 0.65, -1, 1);
      throttle = 1;
    }

    if (throttle > 0) player.speed += PLAYER_ACCEL * throttle * dt;
    else if (throttle < 0) player.speed += PLAYER_ACCEL * throttle * dt;
    else player.speed *= Math.pow(0.42, dt);

    const onRoadBefore = isOnRoad(player.x, player.y);
    const limit = onRoadBefore ? PLAYER_MAX_SPEED : 135;
    player.speed = clamp(player.speed, -72, limit);
    if (!onRoadBefore) player.speed *= Math.pow(0.48, dt);

    const steeringGrip = clamp(Math.abs(player.speed) / 90, 0.18, 1);
    player.angle += steer * 2.25 * steeringGrip * dt * (player.speed >= 0 ? 1 : -1);
    player.x += Math.cos(player.angle) * player.speed * dt;
    player.y += Math.sin(player.angle) * player.speed * dt;

    player.x = clamp(player.x, 18, WORLD.width - 18);
    player.y = clamp(player.y, 18, WORLD.height - 18);

    const theta = Math.atan2((player.y - WORLD.cy) / WORLD.ry, (player.x - WORLD.cx) / WORLD.rx);
    const delta = angleDelta(theta, player.previousTheta);
    if (isOnRoad(player.x, player.y) && Math.abs(delta) < 0.25) {
      player.progress = Math.max(0, player.progress + delta);
    }
    player.previousTheta = theta;
    player.lap = clamp(Math.floor(player.progress / (Math.PI * 2)) + 1, 1, RACE_LAPS);

    const dx = player.x - state.ai.x;
    const dy = player.y - state.ai.y;
    if (dx * dx + dy * dy < 31 * 31) {
      player.speed *= 0.72;
      player.x += dx * 0.025;
      player.y += dy * 0.025;
    }
  }

  function step(dt, input = {}) {
    if (state.status !== "running") return snapshot();
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    if (state.countdown > 0) {
      state.countdown = Math.max(0, state.countdown - dt);
      return snapshot();
    }

    state.elapsed += dt;
    updateAi(dt);
    updatePlayer(dt, input);
    const result = resolveFinish(state.player.progress, state.ai.progress, tuning.raceLength);
    if (result) {
      state.status = result;
      state.player.speed = 0;
      state.ai.speed = 0;
    }
    return snapshot();
  }

  function snapshot() {
    return JSON.parse(JSON.stringify(state));
  }

  return { start, restart, pause, resume, step, snapshot };
}
