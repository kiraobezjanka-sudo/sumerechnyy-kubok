import test from "node:test";
import assert from "node:assert/strict";
import { createGame, isOnRoad, resolveFinish, RACE_LENGTH, WORLD } from "../game-core.js";

test("initial state is idle with fresh cars", () => {
  const state = createGame().snapshot();
  assert.equal(state.status, "idle");
  assert.equal(state.elapsed, 0);
  assert.equal(state.player.progress, 0);
  assert.equal(state.ai.progress, 0);
});

test("start begins countdown and pause freezes every mutation", () => {
  const game = createGame({ countdown: 0 });
  game.start();
  game.step(0.05, { forward: true });
  game.pause();
  const paused = game.snapshot();
  game.step(0.05, { forward: true, right: true });
  assert.deepEqual(game.snapshot(), paused);
  assert.equal(game.resume(), true);
  assert.equal(game.snapshot().status, "running");
});

test("restart clears elapsed time, progress and speed", () => {
  const game = createGame({ countdown: 0 });
  game.start();
  for (let i = 0; i < 20; i++) game.step(0.05, { forward: true });
  assert.ok(game.snapshot().elapsed > 0);
  game.restart();
  const state = game.snapshot();
  assert.equal(state.status, "running");
  assert.equal(state.elapsed, 0);
  assert.equal(state.player.speed, 0);
  assert.equal(state.player.progress, 0);
});

test("idle input cannot move cars or advance the timer", () => {
  const game = createGame();
  const before = game.snapshot();
  game.step(0.05, { forward: true, right: true });
  assert.deepEqual(game.snapshot(), before);
});

test("finish resolution only returns a terminal result at race length", () => {
  assert.equal(resolveFinish(RACE_LENGTH - 0.01, RACE_LENGTH - 0.02), null);
  assert.equal(resolveFinish(RACE_LENGTH, RACE_LENGTH - 0.01), "won");
  assert.equal(resolveFinish(RACE_LENGTH - 0.01, RACE_LENGTH), "lost");
});

test("road boundaries distinguish track from infield and exterior", () => {
  assert.equal(isOnRoad(WORLD.cx + WORLD.rx, WORLD.cy), true);
  assert.equal(isOnRoad(WORLD.cx, WORLD.cy), false);
  assert.equal(isOnRoad(0, 0), false);
});

test("a clean pointer-driven line can complete two laps and win", () => {
  const game = createGame({ countdown: 0 });
  game.start();
  for (let frame = 0; frame < 1600 && game.snapshot().status === "running"; frame++) {
    const state = game.snapshot();
    const targetAngle = -Math.PI / 2 + state.player.progress + 0.52;
    game.step(0.02, {
      pointer: {
        active: true,
        x: WORLD.cx + WORLD.rx * Math.cos(targetAngle),
        y: WORLD.cy + WORLD.ry * Math.sin(targetAngle),
      },
    });
  }
  const finished = game.snapshot();
  assert.equal(finished.status, "won");
  assert.ok(finished.player.progress >= RACE_LENGTH);
});

test("an idle player loses when the opponent completes the race", () => {
  const game = createGame({ countdown: 0 });
  game.start();
  for (let frame = 0; frame < 1600 && game.snapshot().status === "running"; frame++) game.step(0.02, {});
  assert.equal(game.snapshot().status, "lost");
});
