"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { load, context } = require("./loadGameData")();
load("gameEndStats.js");

function player(name, totals) {
	return { name, overallStats: { points: 0, damage: 0, kills: 0, shots: 0, misses: 0, ...totals } };
}

test("DOSBox one-round Survival awards preserve wording, tie order and panel sizes", () => {
	const awards = context.endAwards([player("a", { kills: -1, shots: 1, misses: 1 }), player("b", { points: 1 })]);
	assert.deepEqual(Array.from(awards, a => [a.title, a.caption, Array.from(a.winners, p => p.name)]), [
		["The Winner", "With a total of 1 points:", ["b"]],
		["The Mayhem Award", "With a total of 0 damage:", ["a", "b"]],
		["The Assassin Award", "With a total of 0 frags:", ["b"]],
		["The Sniper Award", "With a hit percentage of 0%:", ["a", "b"]]
	]);
	assert.deepEqual(Array.from(context.endBoxes(awards, 319, 239), b => [b.top, b.bottom]),
		[[106, 160], [170, 234], [244, 298], [308, 372], [6, 24]]);
});

test("negative leaders qualify and accuracy ties are decided before rounding", () => {
	const awards = context.endAwards([
		player("c", { kills: -1, shots: 8, misses: 7 }),
		player("a", { kills: -2, shots: 100, misses: 88, damage: 42 }),
		player("b", { kills: -1, shots: 16, misses: 14 })
	]);
	assert.equal(awards[1].winners[0].name, "a");
	assert.equal(awards[2].caption, "With a total of -1 frags:");
	assert.equal(awards[3].caption, "With a hit percentage of 12%:");
	for (const i of [2, 3]) assert.deepEqual(Array.from(awards[i].winners, p => p.name), ["c", "b"]);
});

test("5 ms steps launch 15 rockets, burst into eight sparks each, fade and relaunch", () => {
	let random = 0;
	const counts = new Map();
	const advance = context.createFireworks(799, 599, [], (x, y, color) => {
		if (color) counts.set(color, (counts.get(color) || 0) + 1);
	}, () => random);
	advance(4);
	assert.equal(counts.size, 0);
	advance(1);
	assert.equal(counts.get(41), 15);
	advance(755);
	counts.clear();
	advance(5);
	assert.equal(counts.get(1), 120);
	random = 0.99; // Fade fully before the sparks leave the screen.
	advance(180);
	assert.ok(counts.has(9));
	assert.ok(counts.has(41));
});

test("fireworks skip panel margins during drawing and erasing", () => {
	const advance = context.createFireworks(799, 599,
		[{ left: 358, right: 365, top: 595, bottom: 599 }], () => assert.fail("panel overwritten"), () => 0);
	advance(5);
});

test("fireworks preserve ordinary frames but discard a suspended tab's backlog", () => {
	assert.equal(context.fireworkFrameMs(16.7), 16.7);
	assert.equal(context.fireworkFrameMs(600000), 100);
});
