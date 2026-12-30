"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const loadGameData = require("./loadGameData");

// Drive the actual cannon, shot, stats and shop controllers on flat terrain.
function match(rounds = 2, order = 1) {
	const { catalogue, load, context } = loadGameData();
	for (const file of ["lib/keyboard-codes", "colors", "global", "gameFCannon", "gameEndShot",
		"gameShowStats", "gameShopTransactions", "gameShop", "game"]) load(file + ".js");
	const state = { signs: [], shields: new Map(), exits: 0 };
	const shop = { container: {}, draw(view) { state.view = view; } };
	const graphics = {
		container: { addChild(child) { assert.equal(child, shop.container); } },
		generateLand: () => Array(800).fill(300),
		isGround: (x, y) => y >= 300,
		showRoundSign(n) { state.signs.push(n); },
		updateOverviewAfterCurrentPlayerChange(p) { state.player = p; },
		setTankShieldVisibility(color, visible) { state.shields.set(color, visible); },
		showRoundStatsPrimary(model) { state.stats = model; },
		showRoundStatsSecondary(model) { state.stats = model; },
		hideRoundStats() { state.stats = null; },
		updateWeaponsContainer(p, weapons, top, bottom) { state.bounds = [top, bottom]; },
		drawShot(x, y) { state.highest = Math.min(state.highest ?? Infinity, y); }
	};
	for (const name of ["clearGameImage", "drawLand", "updateWind", "updateTankPosition",
		"setCannonAngle", "setTankVisibility", "hideRoundSign", "setTankArrowVisibility",
		"updatePowerText", "updateCannonAngleAndText", "updateWeaponNameAndAmmoText",
		"updateGameImage", "drawExplosionCircle", "clearExplosionCircle", "moveDirt",
		"showComment", "hideComment", "addExplosionDotToExplodingTankContainer",
		"clearExplodingTankContainer", "showWeaponsContainer", "hideWeaponsContainer"]) {
		graphics[name] = () => {};
	}
	let alternate = false;
	context.Math = Object.assign(Object.create(Math), { random: () => (alternate = !alternate) ? 0.3 : 0.7 });
	context.createjs = { Shape: class {} };
	context.putPixel = () => {};
	context.gameEngine.isKeyDown = {};
	context.createGameGraphics = () => graphics;
	context.createShopGraphics = () => shop;
	const game = context.createGame(catalogue, () => state.exits++, null, null, {
		FStartOrder: false, StartOrder: order, SoundOn: false, NoWind: true, FastShot: true
	});
	state.start = () => {
		game.initGame(["Ace", "Bob"], { numRounds: rounds, winCon: 0 });
		game.onShow();
	};
	state.press = (...keys) => {
		for (const key of keys) {
			assert.ok(context.Keys[key], key);
			game.onKeyDown(null, context.Keys[key]);
		}
	};
	state.fire = () => {
		state.highest = undefined;
		state.press("SPACE");
		for (let i = 0; i < 10; i++) game.onTick(null, 1);
	};
	state.finishRound = () => {
		state.press("ENTER", "PAGE_DOWN", "END", ...Array(11).fill("LEFT_ARROW"));
		state.fire();
		assert.ok(state.stats);
	};
	state.shop = shop.container;
	state.start();
	return state;
}

test("new match starts on the field with only the Pascal starter equipment", () => {
	const m = match();
	assert.deepEqual(m.signs, [1]);
	assert.equal(m.shop.visible, false);
	assert.deepEqual(Array.from(m.player.weaponList, w => [w.weaponIndex, w.ammo]), [[0, -1], [1, 5], [2, 1]]);
	assert.equal(m.player.parachutes, 0);
	assert.equal(m.player.overallStats.profit, 0);
});

test("secondary stats lead to losers-first shopping and award income only once", () => {
	const m = match();
	m.finishRound();
	m.press("SPACE", "SPACE", "SPACE");
	assert.match(m.stats.hintText, /visit shop/);
	m.press("ESCAPE");
	assert.equal(m.shop.visible, true);
	assert.equal(m.view.player.name, "Ace");
	assert.equal(m.view.player.overallStats.profit, 4000);
	assert.equal(m.view.player.weaponList[1].ammo, 4);
	m.press("SPACE");
	assert.equal(m.view.player.name, "Bob");
	assert.equal(m.view.player.overallStats.profit, 6000);
	m.press("ESCAPE", "KEY_N");
	assert.deepEqual(m.signs, [1]);
});

test("purchases survive the round reset and the purchased weapon can be fired", () => {
	const m = match();
	m.finishRound();
	m.press("ESCAPE", "DOWN_ARROW", "DOWN_ARROW", "ENTER", "END", "UP_ARROW", "ENTER",
		...Array(5).fill("UP_ARROW"), "ENTER", "SPACE", "ESCAPE", "KEY_Y");
	assert.deepEqual(m.signs, [1, 2]);
	assert.equal(m.shop.visible, false);
	const p = m.player;
	assert.equal(p.name, "Ace");
	assert.equal(p.armour, 200);
	assert.equal(p.parachutes, 1);
	assert.equal(p.overallStats.profit, 0);
	assert.equal(p.currentWep, 0);
	assert.equal(p.roundStats.shots, 0);
	assert.equal(p.overallStats.shots, 1);
	assert.deepEqual([p.power, p.maxPower, p.angle], [500, 1000, Math.PI / 4]);
	m.press("ENTER", "TAB", "END");
	assert.deepEqual(m.bounds, [0, 3]);
	m.press("ENTER");
	assert.equal(p.weaponList[p.currentWep].weaponIndex, 3);
	m.fire();
	assert.equal(p.roundStats.shots, 3);
	assert.equal(p.weaponList.length, 3);
});

test("shield bends a projectile and selling it clears the next round's shield", () => {
	const m = match(3, 2);
	m.finishRound();
	m.press("ESCAPE");
	assert.equal(m.view.player.name, "Bob");
	m.press("RIGHT_ARROW", "DOWN_ARROW", "ENTER", "ENTER", "LEFT_ARROW", "END",
		...Array(6).fill("UP_ARROW"), "ENTER", ...Array(4).fill("DOWN_ARROW"), "ENTER", "ESCAPE", "KEY_Y");
	const bob = m.player;
	assert.equal(bob.name, "Bob");
	assert.equal(m.shields.get(bob.color), true);
	m.press("ENTER", "END", ...Array(10).fill("LEFT_ARROW"), ...Array(5).fill("UP_ARROW"));
	m.fire();
	assert.ok(m.highest < 240, "shield should lift the shot above its normal apex");
	assert.equal(m.player.name, "Ace");
	m.press("END", ...Array(11).fill("LEFT_ARROW"));
	m.fire();
	m.press("ESCAPE", "RIGHT_ARROW", "END", "ENTER", "ESCAPE", "KEY_Y");
	assert.deepEqual(m.signs, [1, 2, 3]);
	assert.equal(m.shields.get(bob.color), false);
	assert.equal(bob.armour, 200);
	assert.equal(bob.overallStats.profit, 8500);
});

test("final statistics skip shopping and a second match starts fresh", () => {
	const m = match(1);
	m.finishRound();
	assert.match(m.stats.hintText, /return to menu/);
	m.press("ESCAPE");
	assert.equal(m.exits, 1);
	assert.equal(m.shop.visible, false);
	assert.equal(m.view, undefined);
	m.start();
	m.finishRound();
	assert.equal(m.stats.roundTitle.endsWith(" 1"), true);
	assert.equal(m.player.overallStats.shots, 1);
	assert.equal(m.player.weaponList[1].ammo, 4);
});

test("damaged armour carries into the second shop and a repair survives into round three", () => {
	const m = match(3);
	m.finishRound();
	m.press("ESCAPE", "END", ...Array(4).fill("UP_ARROW"), "ENTER", "ESCAPE", "KEY_Y");
	const ace = m.player;
	assert.equal(ace.armour, 1000);
	m.press("ENTER", "END");
	m.fire();
	assert.ok(ace.armour > 0 && ace.armour < 1000);
	assert.equal(ace.maxPower, 1000);
	const remaining = ace.armour;
	m.press("END", ...Array(11).fill("LEFT_ARROW"));
	m.fire();
	m.press("ESCAPE", "SPACE", "END");
	assert.equal(m.view.player, ace);
	assert.equal(ace.armour, remaining);
	m.press("ENTER", "ESCAPE", "KEY_Y");
	assert.equal(ace.armour, remaining + Math.floor((1000 - remaining) / 2));
	assert.equal(ace.overallStats.profit, 6000 - 1333);
	assert.equal(m.player.name, "Bob");
	m.finishRound();
	m.press("ESCAPE");
	assert.equal(m.exits, 1);
	assert.equal(m.shop.visible, false);
});
