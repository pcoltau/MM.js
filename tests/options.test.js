"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const loadGameData = require("./loadGameData");

function options(storage = new Map(), overrides = {}) {
	const { load, context, binary } = loadGameData();
	for (const file of ["global", "lib/keyboard-codes", "options"]) load(file + ".js");
	context.localStorage = {
		getItem: key => storage.get(key),
		setItem: (key, value) => storage.set(key, value)
	};
	const config = { ...context.readConfigFile(binary("config").toString().replaceAll("\r", "")), ...overrides };
	const m = { config, context, storage, modes: [], exits: [], now: 0 };
	context.performance = { now: () => m.now };
	const screen = context.createOptions({
		draw(rows, selected, prompt) { Object.assign(m, { rows, selected, prompt }); }
	}, config, mode => m.modes.push(mode), applied => m.exits.push(applied));
	m.open = screen.onShow;
	m.press = (...keys) => {
		for (const key of keys) {
			assert.ok(context.Keys[key], key);
			screen.onKeyDown(null, context.Keys[key]);
		}
	};
	m.repeat = key => screen.onKeyDown(null, context.Keys[key], true);
	m.tick = ms => {
		m.now += ms;
		screen.onTick(null, ms / 1000);
	};
	m.open();
	return m;
}

const down = "DOWN_ARROW", up = "UP_ARROW", left = "LEFT_ARROW", right = "RIGHT_ARROW";

test("stock DOSBox labels, navigation wrap and Escape discard", () => {
	const m = options();
	assert.deepEqual(Array.from(m.rows, r => r.text), ["Losers first", "Random", "Rich", "Off",
		"Tank color", "On", "1.2 sec.", "On", "35 segments", "Hilly", "On", "On", "640x480"]);
	m.press(up, left);
	assert.equal(m.selected, 12);
	assert.equal(m.rows[12].text, "1280x1024");
	m.press(down, left, down);
	assert.equal(m.selected, 2);
	assert.equal(m.rows[1].disabled, true);
	assert.equal(m.rows[1].text, "By Playernumber");
	m.press(up, left);
	assert.equal(m.selected, 0);
	assert.equal(m.rows[1].text, "Random");
	m.press("ESCAPE");
	assert.deepEqual(m.exits, [false]);
	assert.equal(m.storage.size, 0);
	m.open();
	assert.equal(m.rows[0].text, "Losers first");
	assert.equal(m.rows[12].text, "640x480");
});

test("approved quirk preserves the configured first round flag across apply and reload", () => {
	for (const initial of [true, false]) {
		const m = options(new Map(), { FStartOrder: initial });
		m.press(down, right);
		assert.equal(m.rows[1].text, initial ? "By Playernumber" : "Random");
		m.press("ENTER");
		assert.equal(m.config.FStartOrder, initial);
		m.open();
		assert.equal(m.rows[1].text, initial ? "Random" : "By Playernumber");
		const reloaded = options(m.storage, { FStartOrder: initial });
		assert.equal(reloaded.rows[1].text, m.rows[1].text);
	}
});

test("DOSBox By Playernumber, Poor, Dunes and inverted booleans survive a rejected resize", () => {
	const m = options();
	m.press(left, down, right, right, down, right, down, right, down, right, down,
		...Array(9).fill(right), down, right, down, right, down, right, down, right, down, right,
		down, right, "ENTER");
	assert.equal(m.prompt, "resize");
	assert.equal(m.storage.size, 0);
	m.press("KEY_N");
	assert.deepEqual(m.modes, []);
	assert.deepEqual(m.exits, [true]);
	const loaded = options(m.storage);
	assert.deepEqual(loaded.config, {
		StartOrder: 4, FStartOrder: "true", Economy: 1, NoWind: false, Tracers: false,
		TraceColAsTank: false, FastShot: false, CommentDelay: 0, PBut: true, LandComplex: 40,
		LandSmooth: 16, SoundOn: false, Fading: false, Resolution: 2,
		Players: "4", Rounds: "15", WinCondit: "1"
	});
	loaded.press(right, down, down, right, down, down, right, down, down, right, down, down,
		right, right, right, down, right, "ENTER");
	assert.equal(loaded.config.Tracers, true);
	assert.equal(loaded.config.TraceColAsTank, false);
	assert.equal(loaded.config.CommentDelay, 100);
	assert.equal(loaded.config.LandComplex, 5);
	assert.equal(loaded.config.LandSmooth, 4);
});

test("video preview needs a second Y and reverts on N or ten seconds", () => {
	for (const answer of ["KEY_Y", "KEY_N", null]) {
		const m = options();
		m.press(up, right, "ENTER", "KEY_Y");
		assert.deepEqual(m.modes, [3]);
		assert.equal(m.prompt, "keep");
		m.tick(9999);
		assert.deepEqual(m.exits, []);
		if (answer) m.press(answer);
		else m.tick(1);
		m.tick(10000);
		assert.deepEqual(m.exits, [true]);
		const keep = answer === "KEY_Y";
		assert.deepEqual(m.modes, keep ? [3] : [3, 2]);
		assert.equal(options(m.storage).config.Resolution, keep ? 3 : 2);
	}
});

test("holding Y cannot accept both resolution prompts", () => {
	const m = options();
	m.press(up, right, "ENTER", "KEY_Y");
	m.repeat("KEY_Y");
	assert.deepEqual(m.exits, []);
	assert.equal(m.storage.size, 0);
	m.press("KEY_Y");
	assert.equal(m.config.Resolution, 3);
});

test("a late Y before the next animation frame still rolls back the preview", () => {
	const m = options();
	m.press(up, right, "ENTER", "KEY_Y");
	m.now += 10001;
	m.press("KEY_Y");
	assert.deepEqual(m.modes, [3, 2]);
	assert.equal(m.config.Resolution, 2);
});

test("all four Pascal modes update the canvas, playfield bounds and centre", () => {
	const { context } = options();
	const canvas = { style: {} };
	for (const [mode, w, h] of [[2, 640, 480], [3, 800, 600], [4, 1024, 768], [6, 1280, 1024]]) {
		context.setVideoMode(canvas, mode);
		assert.deepEqual([canvas.width, canvas.height], [w, h]);
		const bounds = vm.runInContext("[GET_MAX_X, GET_MAX_Y, SCREEN_WIDTH_CENTER, SCREEN_HEIGHT_CENTER]", context);
		assert.deepEqual(Array.from(bounds), [w - 1, h - 1, w / 2 - 1, h / 2 - 1]);
	}
});

test("invalid saved values fall back to the file and blocked storage retains session edits", () => {
	const m = options({ get: () => '{"Resolution":5,"Economy":99,"FastShot":"bad","Players":0}' });
	assert.equal(m.config.Resolution, 2);
	assert.equal(m.config.Economy, 3);
	assert.equal(m.config.FastShot, true);
	assert.equal(m.config.Players, "4");
	const blocked = options({ get() { throw Error("blocked"); }, set() { throw Error("blocked"); } });
	blocked.press(down, down, right, "ENTER");
	blocked.open();
	assert.equal(blocked.rows[2].text, "Wealth");
});

test("applying options rebuilds gameplay with the accepted setup and new screen bounds", () => {
	const { context, load, binary } = loadGameData();
	for (const file of ["global", "lib/keyboard-codes", "options", "main"]) load(file + ".js");
	context.performance = { now: () => 0 };
	const graphics = { clear() { return this; }, beginFill() { return this; },
		drawRect() { return this; }, endFill() {} };
	context.createjs = { Shape: class { graphics = graphics; cache() {} } };
	const stage = { canvas: { style: {} }, numChildren: 2, addChild() {}, removeChild() {}, addChildAt() {} };
	let select, selection, setup, gameplay;
	context.createMenu = (choose, assets, index) => {
		select = choose;
		selection = index;
		return {};
	};
	context.createOptionsGraphics = () => ({ draw() {} });
	context.createAbout = () => ({});
	context.createGameSetup = (done, exit, assets, config) => {
		setup = { ...config };
		return { getSettings: () => ({ numPlayers: 3, numRounds: 2, winCon: 4 }) };
	};
	context.createGame = (catalogue, exit, assets, canvas, config) => {
		gameplay = { ...config };
		return {};
	};
	const engine = context.gameEngine;
	engine.onInit(stage, { getResult: id => id === "config" ? binary(id).toString() : binary(id) });
	const tick = () => engine.onTick(stage, 1);
	tick();
	tick();
	assert.equal(stage.canvas.width, 640);
	select(1);
	tick();
	tick();
	tick();
	for (const key of [down, down, right, down, right, up, up, up, up, up, right, down, right, "ENTER", "KEY_Y", "KEY_Y"]) {
		engine.onKeyDown(stage, context.Keys[key]);
	}
	tick();
	assert.equal(selection, 1);
	assert.equal(stage.canvas.width, 800);
	assert.deepEqual([setup.Players, setup.Rounds, setup.WinCondit], [3, 2, 5]);
	assert.equal(gameplay.NoWind, false);
	assert.equal(gameplay.Economy, 4);
	assert.equal(gameplay.Fading, false);
	assert.equal(vm.runInContext("game.currentState", context), "menuObj");
});
