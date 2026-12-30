"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const loadGameData = require("./loadGameData");

function setup() {
	const { load, context } = loadGameData();
	for (const file of ["lib/keyboard-codes", "global", "colors", "gameSetupSettingsDialog",
		"gameSetupPlayerNamesDialog", "gameSetup"]) load(file + ".js");
	context.createjs = {
		Container: class { addChild() {} removeChild() {} },
		Shape: class {}, Shadow: class {}
	};
	for (const fn of ["drawBox", "showPCX", "drawFrame", "line", "outTextXY",
		"barAsShape", "outTextXYAsText"]) context[fn] = () => ({});
	const state = { cancelled: 0 };
	const dialog = context.createGameSetup(names => { state.names = Array.from(names); },
		() => state.cancelled++, null, { Players: 4, Rounds: 3, WinCondit: 1 });
	state.open = dialog.onShow;
	state.settings = () => ({ ...dialog.getSettings() });
	state.press = (...keys) => keys.forEach(key => dialog.onKeyDown(null, context.Keys[key]));
	state.type = text => Array.from(text, c => dialog.onKeyPress(null, c.charCodeAt(0)));
	state.open();
	return state;
}

test("accepted setup persists for the session, while cancelled changes and old names do not", () => {
	const m = setup();
	m.press("LEFT_ARROW", "DOWN_ARROW", "LEFT_ARROW", "DOWN_ARROW", "RIGHT_ARROW", "ENTER");
	m.type("a\rb\rc\r");
	assert.deepEqual(m.names, ["a", "b", "c"]);
	m.open();
	m.press("RIGHT_ARROW", "DOWN_ARROW", "RIGHT_ARROW", "DOWN_ARROW", "RIGHT_ARROW", "ESCAPE");
	assert.equal(m.cancelled, 1);
	m.open();
	m.press("ENTER");
	assert.deepEqual(m.settings(), { numPlayers: 3, numRounds: 2, winCon: 1 });
	m.type("x\ry\rz\r");
	assert.deepEqual(m.names, ["x", "y", "z"]);
});

test("names accept the six Danish letters, spaces and periods, reject hyphens and cap at 18", () => {
	const m = setup();
	m.press("LEFT_ARROW", "LEFT_ARROW", "ENTER");
	const letters = "\u00e6\u00c6\u00f8\u00d8\u00e5\u00c5";
	m.type("\ra-1. " + letters + "\r1234567890123456789");
	m.press("BACKSPACE");
	m.type("z\r");
	assert.deepEqual(m.names, ["a1. " + letters, "12345678901234567z"]);
});

test("setup wraps player, round and win condition limits in both directions", () => {
	const m = setup();
	m.press("LEFT_ARROW", "LEFT_ARROW", "LEFT_ARROW", "DOWN_ARROW", "LEFT_ARROW",
		"LEFT_ARROW", "LEFT_ARROW", "DOWN_ARROW", "LEFT_ARROW", "ENTER");
	assert.deepEqual(m.settings(), { numPlayers: 8, numRounds: 99, winCon: 5 });
	m.open();
	m.press("RIGHT_ARROW", "DOWN_ARROW", "RIGHT_ARROW", "DOWN_ARROW", "RIGHT_ARROW", "ENTER");
	assert.deepEqual(m.settings(), { numPlayers: 2, numRounds: 1, winCon: 0 });
});

test("main transition blocks input through blackout and reveals the round after fade-in", () => {
	const { context, load } = loadGameData();
	load("global.js");
	load("main.js");
	const game = require("node:vm").runInContext("game", context);
	const events = [];
	const stage = { numChildren: 2, removeChild() {}, addChildAt() {} };
	const engine = context.gameEngine;
	const tick = ms => engine.onTick(stage, ms / 1000);
	game.fadingLayer = { alpha: 0 };
	game.currentState = "gameSetupObj";
	game.gameSetupObj = { onKeyPress() { events.push("name"); } };
	game.nextState = "gameObj";
	game.gameObj = {
		onShow() { events.push("field"); },
		onVisible() { events.push("sign"); },
		onKeyDown() { events.push("key"); }
	};
	game.currentTransition = "fadeOut";
	engine.onKeyPress(stage, 65);
	tick(191);
	assert.deepEqual(events, []);
	tick(1);
	assert.equal(game.fadingLayer.alpha, 1);
	tick(0);
	tick(251);
	engine.onKeyDown(stage, 13);
	assert.deepEqual(events, ["field"]);
	tick(1);
	engine.onKeyDown(stage, 13);
	assert.deepEqual(events, ["field", "sign", "key"]);
});
