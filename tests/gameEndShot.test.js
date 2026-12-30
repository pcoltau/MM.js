"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../gameEndShot.js"), "utf8");
const endShot = vm.runInNewContext(source + "\nendShot", {
	GET_MAX_X: 320, GET_MAX_Y: 240,
	ArmourTypes: { NoArmour: 0 },
	createjs: { Shape: class {} },
	putPixel() {},
	Math: Object.assign(Object.create(Math), { random: () => 0.5 })
});

function tank(posX, overrides = {}) {
	return {
		posX, posY: 100, name: "Tank" + posX, color: posX,
		maxPower: 1000, power: 1000, armour: 0, parachutes: 0,
		currentWep: 0, weaponList: [{ weaponIndex: 0, ammo: -1 }],
		roundStats: { damage: 0, shots: 0, misses: 0, headshots: 0, kills: 0 },
		...overrides
	};
}

function fire(players, impacts, { delay = 100, type = "missile", wind = 0 } = {}) {
	const events = [];
	const sounds = [];
	const graphics = {
		showComment(c) { events.push(c.text); },
		hideComment() { events.push("hide"); },
		setTankVisibility(color) { events.push("explode " + color); },
		clearExplodingTankContainer() { events.push("clear"); },
		setTankParachuteVisibility(color, visible) { events.push("chute " + visible); },
		updateTankPosition(color, x, y) { graphics.lastPosition = [x, y]; },
		isGround(x, y) { return y >= 102; },
		setTankShieldVisibility() {},
		addExplosionDotToExplodingTankContainer() {},
		updateGameImage() {}
	};
	const shots = impacts.map(row => row.map(px => ({ px, py: 100, miss: true })));
	const shot = endShot(graphics, Array(321).fill(102), 0, players,
		players.filter(p => p.maxPower > 0).length, shots, wind,
		[{ dam: 10, class: type, leaps: shots[0].length }],
		n => events.push("done " + n),
		{ commentDelayMs: delay, playSound: (...args) => sounds.push(args) });
	return { events, sounds, graphics, tick: ms => shot.onTick(null, ms / 1000) };
}

test("stationary survivors get separate timed comments in player order", () => {
	const players = [tank(20), tank(100), tank(180)];
	const { events, tick } = fire(players, [[105], [185]]);
	assert.deepEqual(events, ["Tank20 cracked Tank100."]);
	assert.equal(players[1].power, 625);
	assert.equal(players[2].power, 1000);
	tick(99);
	assert.equal(events.length, 1);
	tick(1);
	assert.equal(players[2].power, 625);
	tick(100);
	assert.deepEqual(events, ["Tank20 cracked Tank100.", "hide", "Tank20 cracked Tank180.", "hide", "done 3"]);
	assert.equal(players[0].roundStats.damage, 750);
});

test("a miss completes once and consumes only the last finite round", () => {
	const shooter = tank(20);
	shooter.weaponList.push({ weaponIndex: 0, ammo: 1 });
	shooter.currentWep = 1;
	const { events, tick } = fire([shooter, tank(100)], [[250]]);
	tick(1000);
	assert.deepEqual(events, ["done 2"]);
	assert.equal(shooter.currentWep, 0);
	assert.equal(shooter.weaponList.length, 1);
	assert.equal(shooter.weaponList[0].ammo, -1);
	assert.equal(shooter.roundStats.misses, 1);
});

test("unprotected fall applies damage only on landing and draws the final position", () => {
	const target = tank(100, { posY: 40, armour: 100, shield: true });
	const { tick, graphics, sounds, events } = fire([tank(20), target], [[250]]);
	assert.equal(target.power, 1000);
	// 109 steps move 59.95 pixels. Step 110 reaches 101.05, rounded to 101.
	tick(436);
	assert.equal(target.power, 1000);
	tick(4);
	assert.equal(target.power, 800);
	assert.equal(target.shield, false);
	assert.deepEqual(graphics.lastPosition, [100, 101]);
	assert.deepEqual(sounds, [[150, 5]]);
	tick(100);
	assert.equal(events.at(-1), "done 2");
});

test("parachute drifts with wind without damage or a comment", () => {
	const target = tank(100, { posY: 90, parachutes: 1 });
	const { tick, events } = fire([tank(20), target], [[250]], { wind: 20 });
	tick(1000);
	assert.deepEqual(events, ["chute true", "chute false", "done 2"]);
	assert.equal(target.parachutes, 0);
	assert.equal(target.posX, 105);
	assert.equal(target.power, 1000);
});

test("fatal comments last through explosions and tied victims share a place", () => {
	const players = [tank(20), tank(100), tank(180), tank(220, { maxPower: 0 })];
	const { events, tick, sounds } = fire(players, [[100], [180], [220]], { delay: 60000 });
	for (let i = 0; i < 2; i++) tick(10000);
	assert.deepEqual(events, [
		"Tank20 made a HEADSHOT on Tank100.", "explode 100", "clear", "hide",
		"Tank20 made a HEADSHOT on Tank180.", "explode 180", "clear", "hide", "done 1"
	]);
	assert.equal(sounds.filter(([hz, ms]) => hz === 200 && ms === 1).length, 200);
	assert.deepEqual(players.map(p => p.roundStats.place), [undefined, 3, 3, undefined]);
	assert.deepEqual(players[0].roundStats, { shots: 3, misses: 1, damage: 2200, kills: 2, headshots: 2 });
});

test("self kill counts as a miss without credit for damage or headshots", () => {
	const shooter = tank(20);
	const { tick, events } = fire([shooter, tank(100)], [[20]]);
	tick(10000);
	assert.equal(events[0], "Tank20 suicided!");
	assert.deepEqual(shooter.roundStats, { shots: 1, misses: 1, damage: 0, kills: -1, headshots: 0, place: 2 });
});

test("piercing blast bypasses armour and a fatal hit preserves the parachute", () => {
	const target = tank(100, { posY: 99, armour: 500, parachutes: 1 });
	const { tick, events } = fire([tank(20), target], [[100]], { type: "piercing" });
	tick(500);
	tick(10000);
	assert.equal(target.parachutes, 1);
	assert.equal(target.armour, 495);
	assert.equal(target.maxPower, -100);
	assert.equal(events.at(-1), "done 1");
});

test("leaps count separately and zero delay advances on the next tick", () => {
	const shooter = tank(20);
	const target = tank(100, { armour: 400 });
	const { events, tick } = fire([shooter, target], [[105, 250]], { delay: 0, type: "leap" });
	tick(0);
	assert.deepEqual(events, ["Tank20 cracked Tank100.", "hide", "done 2"]);
	assert.equal(target.armour, 25);
	assert.equal(shooter.roundStats.shots, 2);
	assert.equal(shooter.roundStats.misses, 1);
});

test("exact armour depletion leaves the tier in place but removes the shield", () => {
	const target = tank(100, { armour: 750, armourment: 3, shield: true });
	const { tick } = fire([tank(20), target], [[105], [95]]);
	tick(1000);
	assert.equal(target.armour, 0);
	assert.equal(target.armourment, 3);
	assert.equal(target.shield, false);
	assert.equal(target.power, 1000);
});
