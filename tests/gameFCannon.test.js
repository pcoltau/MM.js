"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const loadGameData = require("./loadGameData");

function launch(weapon, { ground = () => false, fastShot = false, sound = false,
	power = 400, angle = Math.PI / 2, posX = 490, posY = 224 } = {}) {
	const { load, context } = loadGameData();
	for (const file of ["global", "colors", "lib/keyboard-codes", "gameFCannon"]) load(file + ".js");
	context.Math = Object.assign(Object.create(Math), { random: () => 0.4 });
	const player = { posX, posY, angle, power, maxPower: 1000 };
	const state = { moves: [], rings: [], fuel: [], sounds: [], finishes: 0 };
	const graphics = {
		isGround(x, y) { state.moves.push([x, y]); return ground(x, y); },
		updateGuidance(value) { state.fuel.push(value); },
		drawExplosionCircle(x, y, radius, color) {
			assert.ok(color);
			state.rings.push(radius);
		},
		drawShot() {}, clearExplosionCircle() {}, updateGameImage() {},
		showGuidance() {}, hideGuidance() {}
	};
	const cannon = context.fireCannon({ shots: 1, dam: 10, exponimp: true, ...weapon },
		[player], 0, 0, Array(800).fill(300), graphics, (_, shots) => {
			state.finishes++;
			state.shots = shots;
		}, { fastShot, playSound: sound ? (...args) => state.sounds.push(args) : null });
	state.tick = ms => cannon.onTick(null, ms / 1000);
	state.press = key => cannon.onKeyDown(context.Keys[key]);
	return state;
}

const guided = { class: "guiding", shots: 5 };

test("GM x-5 consumes one key per movement and uses updated vx for vy", () => {
	for (const [key, sign] of [["LEFT_ARROW", 1], ["RIGHT_ARROW", -1]]) {
		const m = launch(guided, { ground: () => true });
		m.press(key);
		m.press(key);
		m.tick(12);
		const shot = m.shots[0][0];
		const angle = sign * 0.05;
		const vx = -Math.sin(angle) * 400 / 650;
		const vy = -Math.sin(angle) * vx - Math.cos(angle) * 400 / 650 + 0.001;
		assert.ok(Math.abs(shot.vx - vx) < 1e-12);
		assert.ok(Math.abs(shot.vy - vy) < 1e-12);
		assert.deepEqual(m.fuel, [50, 50, 49]);
	}
});

test("passive drain exhausts 50 fuel in 2000 steps, after which steering stops", () => {
	const m = launch(guided, { fastShot: true, power: 1000, angle: 0 });
	m.tick(1999);
	assert.equal(m.moves.length, 2000);
	assert.equal(m.fuel.length, 2001);
	assert.equal(m.fuel.at(-1), 0);
	m.press("LEFT_ARROW");
	m.tick(1);
	assert.equal(m.fuel.length, 2001);
});

test("GM x-5 reproduces the direction and approximate offset of the DOSBox shot", () => {
	const m = launch(guided, { ground: (_, y) => y >= 225 });
	// The DOSBox tap followed launch immediately. Its exact tick was not measured.
	m.tick(100);
	m.press("LEFT_ARROW");
	m.tick(3000);
	assert.ok(Math.abs(m.shots[0][0].px - (490 - 33)) < 5);
	const straight = launch(guided);
	straight.tick(3000);
	assert.equal(Math.round(straight.shots[0][0].px), 490);
});

test("FastShot and three active missiles each use one ms per projectile", () => {
	for (const [shots, fastShot, moves] of [[1, false, 5], [2, false, 5], [3, false, 10], [2, true, 10]]) {
		const m = launch({ class: "multishot", shots }, { fastShot });
		m.tick(9);
		assert.equal(m.moves.length, moves);
	}
});

test("a roller waits ten ms on flat ground then draws exactly one ring per ms", () => {
	const m = launch({ class: "roller" }, { ground: () => true });
	m.tick(11);
	assert.deepEqual(m.rings, []);
	m.tick(1);
	assert.deepEqual(m.rings, [1]);
	m.tick(9);
	assert.deepEqual(m.rings, [1,2,3,4,5,6,7,8,9,10]);
	assert.equal(m.finishes, 0);
	m.tick(1);
	m.tick(100);
	assert.equal(m.finishes, 1);
});

test("an impact pauses the volley and the last two live missiles slow down", () => {
	const m = launch({ class: "multishot", shots: 3 }, { ground: () => true });
	m.tick(10);
	assert.equal(m.moves.length, 1);
	m.tick(1);
	assert.equal(m.moves.length, 2);
	m.tick(11);
	assert.equal(m.moves.length, 2);
	m.tick(1);
	assert.equal(m.moves.length, 3);
	m.tick(12);
	assert.equal(m.finishes, 1);
});

test("leaps retain fractional positions and sample angles in hundredths of a radian", () => {
	const m = launch({ class: "leap", leaps: 2 }, { ground: () => true });
	m.tick(24);
	const [first, second] = m.shots[0];
	assert.ok(Math.abs(second.px - first.px - Math.cos(1.25) * 400 / 650 * 0.85) < 1e-10);
	assert.ok(Math.abs(second.py - first.py + Math.sin(1.25) * 400 / 650 * 0.85 - 0.001) < 1e-10);
});

test("launch and bounce clicks add their blocking durations only with sound enabled", () => {
	const m = launch({ class: "missile" }, { sound: true, posX: 790, angle: 0, power: 1000 });
	m.tick(4);
	assert.equal(m.moves.length, 0);
	m.tick(1);
	assert.deepEqual(m.sounds, [[200, 5], [250, 2]]);
	m.tick(3);
	assert.equal(m.moves.length, 1);
	m.tick(1);
	assert.equal(m.moves.length, 2);
});

test("MIRV splitting and staggered impacts retain elapsed time across frame boundaries", () => {
	function simulate(frames) {
		const m = launch({ class: "missile", shots: 3 }, { angle: 0, ground: (x, y) => y >= 225 });
		for (const ms of frames) m.tick(ms);
		assert.equal(m.finishes, 1);
		assert.equal(m.shots.length, 3);
		return m.moves;
	}
	const moves = simulate([500]);
	assert.deepEqual(moves, simulate(Array(50).fill(10)));
	assert.deepEqual(moves, simulate(Array(500).fill(1)));
});
