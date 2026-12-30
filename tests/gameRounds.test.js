"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const loadGameData = require("./loadGameData");

// Drive the actual cannon, shot, stats and shop controllers on flat terrain.
function match(rounds = 2, order = 1, fading = false, noWind = true, fixture = {}) {
	const { catalogue, load, context } = loadGameData();
	for (const file of ["lib/keyboard-codes", "colors", "global", "gameFCannon", "gameEndShot",
		"gameShowStats", "gameShopTransactions", "gameShop", "gamePause", "game"]) load(file + ".js");
	const state = { signs: [], shields: new Map(), exits: 0 };
	const end = { container: {}, hide() { state.awards = null; }, show(players) { state.awards = players; },
		tick(ms) { state.fireworks = ms; } };
	context.createEndStatsScreen = () => end;
	const pause = {
		container: { visible: false },
		menu(entries, index) { state.selection = entries[index]; },
		controls(rows, above, below) { state.controls = { rows, above, below }; }
	};
	context.createPauseGraphics = () => pause;
	state.pause = pause.container;
	state.destroyed = [];
	const shop = { container: {}, clear() { state.view = null; }, draw(view) { state.view = view; } };
	const graphics = {
		container: { addChild(child) { assert.ok(child === pause.container || child === end.container || child === shop.container || child === state.curtain); } },
		generateLand: () => Array(800).fill(fixture.height ?? 300),
		isGround: (x, y) => y >= (fixture.height ?? 300),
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
	// Placement retries until the last tank fits. Supply enough distinct
	// positions for every player while keeping the two-player wind sequence.
	const names = fixture.names ?? ["Ace", "Bob"];
	const positions = names.length === 2 ? [0.3, 0.7] :
		names.map((_, i) => (i + 0.5) / names.length);
	let next = 0;
	context.Math = Object.assign(Object.create(Math), { random: fixture.random ?? (() => positions[next++ % positions.length]) });
	context.createjs = { Shape: class {} };
	context.putPixel = () => {};
	graphics.setTankVisibility = (color, visible) => { if (!visible) state.destroyed.push(color); };
	graphics.updateWind = value => { state.wind = value; };
	graphics.setTankArrowVisibility = (_, visible) => { state.arrow = visible; };
	context.barAsShape = () => (state.curtain = {});
	state.held = context.gameEngine.isKeyDown = {};
	context.createGameGraphics = () => graphics;
	context.createShopGraphics = () => shop;
	const game = context.createGame(catalogue, () => state.exits++, null, null, {
		PBut: fixture.passDisabled, Fading: fading, FStartOrder: !!fixture.random, StartOrder: order, SoundOn: false, NoWind: noWind, FastShot: true
	});
	state.tick = ms => game.onTick(null, ms / 1000);
	state.start = () => {
		game.initGame(names, { numRounds: rounds, winCon: 0 });
		game.onShow();
		game.onVisible();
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
	m.tick(4);
	assert.match(m.stats.hintText, /previous statistics or ESC to continue game/);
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
	assert.match(m.stats.hintText, /next statistics or ESC to continue game/);
	m.press("ESCAPE");
	assert.equal(m.exits, 0);
	assert.ok(m.awards);
	m.tick(15);
	assert.equal(m.fireworks, 15);
	m.press("SPACE");
	assert.equal(m.exits, 1);
	assert.equal(m.shop.visible, false);
	assert.equal(m.view, undefined);
	m.start();
	assert.equal(m.awards, null);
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
	assert.equal(m.exits, 0);
	assert.ok(m.awards);
	m.tick(15);
	assert.equal(m.fireworks, 15);
	m.press("SPACE");
	assert.equal(m.exits, 1);
	assert.equal(m.shop.visible, false);
});

test("random order swaps the existing two players twice even when Bob wins", () => {
	const m = match(2, 3);
	m.finishRound();
	assert.equal(m.stats.roundRows[0].name, "Bob");
	m.press("ESCAPE");
	assert.equal(m.view.player.name, "Ace");
	m.press("ESCAPE", "KEY_Y");
	assert.equal(m.player.name, "Ace");
});

test("shop transitions swap at blackout and ignore input until fade-in completes", () => {
	const m = match(2, 1, true);
	m.finishRound();
	m.press("ESCAPE");
	m.tick(191);
	assert.equal(m.shop.visible, false);
	m.tick(1);
	assert.equal(m.shop.visible, true);
	m.press("ENTER", "ESCAPE", "KEY_Y");
	assert.equal(m.view, null);
	m.tick(252);
	assert.equal(m.view.player.overallStats.profit, 4000);
	assert.equal(m.curtain.alpha, 0);
	assert.equal(m.shop.visible, true);
	m.press("ESCAPE", "KEY_Y");
	m.tick(192);
	assert.equal(m.shop.visible, false);
	assert.deepEqual(m.signs, [1]);
	m.tick(252);
	assert.deepEqual(m.signs, [1, 2]);
	assert.equal(m.curtain.alpha, 0);
});

test("equal overall survival points share rank and put the later player first", () => {
	const m = match();
	m.player.overallStats.points = 1;
	m.finishRound();
	assert.deepEqual(Array.from(m.stats.overallRows, row => [row.name, row.rank]),
		[["Bob", 1], ["Ace", 1]]);
});

test("modifier keys leave the round sign up and held Shift still adjusts power by one", () => {
	const m = match();
	m.press("SHIFT", "CTRL", "ALT", "CAPS_LOCK", "NUM_LOCK", "SCROLL_LOCK", "LEFT_META", "RIGHT_META");
	m.press("UP_ARROW");
	assert.equal(m.player.power, 500);
	m.held[16] = true;
	m.press("SHIFT", "UP_ARROW");
	assert.equal(m.player.power, 501);
});

test("ready arrow cycles at 50 ms hidden and 100 ms visible with frame remainder", () => {
	const m = match();
	m.press("ENTER");
	m.tick(49);
	assert.equal(m.arrow, false);
	m.tick(1);
	assert.equal(m.arrow, true);
	m.tick(99);
	assert.equal(m.arrow, true);
	m.tick(1);
	assert.equal(m.arrow, false);
	m.tick(350);
	assert.equal(m.arrow, true);
});

test("fine angle adjustments wrap only after passing the rounded boundary", () => {
	const m = match();
	m.press("ENTER", ...Array(45).fill("NUMPAD_6"));
	assert.equal(Math.abs(Math.round(m.player.angle * 180 / Math.PI)), 0);
	m.press("NUMPAD_6");
	assert.equal(m.player.angle, Math.PI);
	m.press("NUMPAD_4");
	assert.equal(m.player.angle, 0);
});

test("the shop preserves the previous round's wind", () => {
	const m = match(2, 1, false, false);
	const initialWind = m.wind;
	m.press("ENTER", "KEY_P");
	assert.equal(m.wind, initialWind);
	m.press("KEY_P");
	assert.notEqual(m.wind, initialWind);
	const wind = m.wind;
	m.finishRound();
	m.press("ESCAPE", "ESCAPE", "KEY_Y");
	assert.equal(m.wind, wind);
});

test("vertical aim stays exactly vertical after coarse and fine inputs", () => {
	const m = match();
	m.press("ENTER", ...Array(11).fill("LEFT_ARROW"), "NUMPAD_4");
	assert.equal(m.player.angle, Math.PI / 2);
});

test("initial shuffle moves players with their already assigned positions", () => {
	// Three separated positions followed by three swaps of the first two players.
	const samples = [0.1, 0.5, 0.9, 0.1, 0.5, 0.1, 0.5, 0.1, 0.5];
	const m = match(2, 1, false, true, {
		names: ["Ace", "Bob", "Cal"],
		random() {
			assert.ok(samples.length);
			return samples.shift();
		}
	});
	assert.equal(m.player.name, "Bob");
	assert.equal(m.player.posX, 399);
	assert.equal(samples.length, 0);
});

test("bottom-edge placement uses different offsets in SetupGame and SetNewRound", () => {
	const m = match(2, 1, false, true, { height: 581 });
	assert.equal(m.player.posY, 580);
	m.finishRound();
	m.press("ESCAPE", "ESCAPE", "KEY_Y");
	assert.equal(m.player.posY, 579);
});

test("final fade keeps statistics until blackout and blocks early award dismissal", () => {
	const m = match(1, 1, true);
	m.finishRound();
	m.press("ESCAPE");
	m.tick(191);
	assert.ok(m.stats);
	m.tick(1);
	assert.equal(m.stats, null);
	assert.ok(m.awards);
	m.press("SPACE");
	assert.equal(m.exits, 0);
	m.tick(252);
	m.press("SHIFT", "CTRL", "ALT");
	assert.equal(m.exits, 0);
	m.press("ESCAPE");
	assert.equal(m.exits, 1);
});

test("Pause wraps, ignores firing and passing, and resumes the same aim", () => {
	const m = match();
	m.press("ESCAPE"); // dismiss round sign
	assert.equal(m.pause.visible, false);
	m.press("UP_ARROW", "PAGE_DOWN", "ESCAPE", "UP_ARROW");
	assert.equal(m.selection, "End game");
	m.press("DOWN_ARROW", "SPACE", "KEY_P", "HOME", "TAB");
	m.tick(500);
	assert.equal(m.selection, "Continue");
	assert.equal(m.pause.visible, true);
	m.press("ENTER");
	assert.equal(m.pause.visible, false);
	assert.equal(m.player.name, "Ace");
	assert.equal(m.player.power, 525);
	assert.equal(m.player.currentWep, 1);
	m.press("TAB", "ESCAPE");
	assert.equal(m.pause.visible, false);
	m.press("ESCAPE", "DOWN_ARROW", "ESCAPE");
	assert.equal(m.pause.visible, false);
	assert.equal(m.destroyed.length, 0);
});

test("Controls scrolls nine rows and Escape resumes directly, even with passing disabled", () => {
	for (const passDisabled of [false, true]) {
		const m = match(2, 1, false, true, { passDisabled });
		m.press("ENTER", "ESCAPE", "DOWN_ARROW", "DOWN_ARROW", "ENTER", "UP_ARROW");
		assert.equal(m.controls.rows.length, 9);
		assert.equal(m.controls.rows[0], "Up     : Increase Power, rough (+25)");
		assert.equal(m.controls.above, false);
		m.press("DOWN_ARROW", "PAGE_DOWN", "END", "ENTER", "SPACE");
		assert.equal(m.controls.rows[0], "Down   : Decrease Power, rough (-25)");
		assert.ok(m.controls.above && m.controls.below);
		m.press(...Array(9).fill("DOWN_ARROW"));
		assert.equal(m.controls.below, false);
		assert.equal(m.controls.rows[3], "Pg Up  : Change Weapon (previus)");
		assert.equal(m.controls.rows[7].includes("(disabled)"), passDisabled);
		assert.equal(m.controls.rows[8], "Esc    : Pause/Quit");
		m.press("ESCAPE", "UP_ARROW");
		assert.equal(m.pause.visible, false);
		assert.equal(m.player.power, 525);
		m.press("ESCAPE");
		assert.equal(m.selection, "Continue");
	}
});

test("End game exits without scores, awards or shop and leaves no overlay on restart", () => {
	const m = match(1);
	m.press("ENTER", "ESCAPE", "UP_ARROW", "ENTER");
	assert.equal(m.exits, 1);
	assert.equal(m.stats, null);
	assert.equal(m.awards, null);
	assert.equal(m.shop.visible, false);
	m.start();
	assert.equal(m.pause.visible, false);
	assert.equal(m.arrow, false);
});

function massKill(m) {
	m.press("ESCAPE", "DOWN_ARROW", "ENTER");
	m.tick(4);
	m.press("SPACE", "ESCAPE");
	assert.equal(m.pause.visible, false);
	assert.equal(m.stats, null);
	for (let i = 0; i < 10 && !m.stats; i++) m.tick(1000);
	assert.ok(m.stats);
}

test("DOSBox Mass kill ties all survivors and preserves purchased Light Armour", () => {
	const m = match(3, 1, false, true, { names: ["a", "b", "c"] });
	m.press("ENTER");
	massKill(m);
	assert.equal(m.destroyed.length, 3);
	assert.deepEqual(Array.from(m.stats.roundRows, r => [r.name, r.rank]), [["c", 1], ["b", 1], ["a", 1]]);
	m.press("ESCAPE");
	const a = m.view.player;
	assert.equal(a.overallStats.profit, 4000);
	assert.equal(a.overallStats.shots, 0);
	assert.equal(a.overallStats.kills, 0);
	m.press("END", ...Array(6).fill("UP_ARROW"), "ENTER", "ESCAPE", "KEY_Y", "ENTER");
	assert.equal(a.maxPower, 1000);
	massKill(m);
	m.press("ESCAPE");
	assert.equal(m.view.player, a);
	assert.equal(a.armour, 200);
	assert.equal(a.overallStats.profit, 6500);
});

test("Mass kill skips a previous casualty and keeps its negative frag and third place", () => {
	const m = match(1, 1, false, true, { names: ["a", "b", "c"] });
	const a = m.player;
	m.press("ENTER", "END", ...Array(11).fill("LEFT_ARROW"));
	m.fire();
	assert.equal(m.player.name, "b");
	massKill(m);
	assert.equal(m.destroyed.length, 3);
	assert.equal(a.overallStats.kills, -1);
	assert.equal(a.overallStats.profit, 3000);
	assert.equal(m.player.overallStats.profit, 5000);
	assert.deepEqual(Array.from(m.stats.roundRows, r => [r.name, r.rank]), [["c", 1], ["b", 1], ["a", 3]]);
	m.press("ESCAPE");
	assert.ok(m.awards);
});

test("Mass kill destroys eight tanks in player order before showing tied statistics", () => {
	const names = Array.from("abcdefgh");
	const m = match(1, 1, false, true, { names });
	const colors = [];
	m.press("ENTER");
	for (const name of names) {
		assert.equal(m.player.name, name);
		colors.push(m.player.color);
		m.press("KEY_P");
	}
	m.press("ESCAPE", "DOWN_ARROW", "ENTER");
	m.tick(3);
	assert.equal(m.destroyed.length, 0);
	m.tick(1);
	assert.deepEqual(m.destroyed, [colors[0]]);
	for (let i = 0; i < 1500 && !m.stats; i++) m.tick(16);
	assert.deepEqual(m.destroyed, colors);
	assert.deepEqual(Array.from(m.stats.roundRows, r => [r.name, r.rank]),
		names.slice().reverse().map(name => [name, 1]));
});
