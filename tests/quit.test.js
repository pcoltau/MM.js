"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const loadGameData = require("./loadGameData");

function boot() {
	const { context, load, binary } = loadGameData();
	const events = {};
	const canvas = { style: {}, getContext() {} };
	const ticks = [];
	let frame, closed = 0;
	class Container {
		children = [];
		addChild(...items) { this.children.push(...items); }
		removeAllChildren() { this.children = []; }
	}
	context.window = { addEventListener(name, fn) { events[name] = fn; } };
	context.document = { getElementById: () => canvas };
	context.queueMicrotask = queueMicrotask;
	context.createjs = {
		Container, Shadow: class {},
		Text: class { constructor(text) { this.text = text; } },
		Shape: class {
			alpha = 1;
			graphics = { beginFill() { return this; }, drawRect() { return this; }, endFill() {} };
			cache() {}
		},
		Stage: class extends Container {
			canvas = canvas;
			update() { frame = this.children.slice(); }
		},
		Ticker: { on(name, fn) { ticks.push(fn); }, reset() { ticks.length = 0; } },
		LoadQueue: class {
			addEventListener(name, fn) { this.complete = fn; }
			loadManifest() { this.complete(); }
			getResult(id) { return id === "config" ? binary(id).toString() : binary(id); }
		}
	};
	for (const file of ["lib/game-engine", "lib/keyboard-codes", "global", "colors", "options",
		"menu", "gameSound", "main"]) load(file + ".js");
	for (const fn of ["line", "bar", "showPCX", "outTextXY", "drawFrame", "createOptionsGraphics",
		"createOptions", "createGameSetup", "createAbout", "createGame"]) context[fn] = () => {};
	context.window.AudioContext = context.AudioContext = class { close() { closed++; } };
	context.enableGameAudio();
	context.playGameSound.nextTime = 20;
	context.window.onload();
	const tick = (delta = 500) => ticks[0]({ delta });
	tick();
	tick();
	return {
		game: vm.runInContext("game", context), context, ticks, tick,
		frame: () => frame, closed: () => closed,
		key: (which, repeat = false) => events.keydown({ which, repeat, preventDefault() {} }),
		up: which => events.keyup({ which })
	};
}

test("Quit fades for 192 ms, draws the DOS farewell once and stops sound and ticks", async () => {
	const app = boot();
	app.key(38);
	app.key(13);
	app.tick(96);
	assert.equal(app.game.fadingLayer.alpha, 0.5);
	assert.equal(app.closed(), 0);
	app.tick(96);
	await Promise.resolve();
	assert.equal(app.ticks.length, 0);
	assert.equal(app.closed(), 1);
	assert.equal(app.context.playGameSound.nextTime, 0);
	assert.equal(app.frame().length, 1);
	assert.deepEqual(app.frame()[0].children.slice(1).map(t => [t.y, t.text]), [
		[0, "Thank you for playing Mortar Mayhem v1.0"],
		[16, "Official website: http://mortar.address.com"],
		[48, "Press any key to restart or close this tab to quit."]
	]);
});

test("Escape quits from Options highlight without fading and only fresh input restarts", async () => {
	const app = boot();
	app.game.fadingEnabled = false;
	for (let cycle = 0; cycle < 2; cycle++) {
		app.key(40);
		app.key(27);
		app.tick(1);
		await Promise.resolve();
		app.key(27, true);
		assert.equal(app.ticks.length, 0);
		app.key(13);
		assert.equal(app.ticks.length, 1);
		app.tick();
		app.tick();
		app.key(13, true);
		app.key(27, true);
		app.up(27);
		assert.equal(app.game.currentTransition, "running");
		assert.equal(app.game.currentState, "menuObj");
		assert.equal(app.game.fadingEnabled, false);
		// On the last restart, simulate releasing Enter in another window.
		if (cycle === 0) app.up(13);
	}
	app.key(13);
	assert.equal(app.game.nextState, "gameSetupObj");
});
