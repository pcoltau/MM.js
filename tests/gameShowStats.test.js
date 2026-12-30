"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const loadGameData = require("./loadGameData");

function stats(values = {}) {
	return { place: 1, points: 0, shots: 0, misses: 0, headshots: 0, kills: 0,
		damage: 0, profit: 0, ...values };
}

function score(rounds, mode = 0, economy = 3, previous = []) {
	const { context, load } = loadGameData();
	load("lib/keyboard-codes.js");
	load("gameShowStats.js");
	const players = rounds.map((row, i) => ({
		name: "abc"[i], roundStats: stats(row), overallStats: stats(previous[i])
	}));
	const result = { players, exits: 0 };
	const screen = context.createRoundStatsScreen({
		showRoundStatsPrimary(model) { result.view = model; },
		showRoundStatsSecondary(model) { result.view = model; }
	});
	screen.show(players, 1, mode, economy, () => result.exits++);
	result.press = key => screen.onKeyDown(null, context.Keys[key]);
	result.tick = ms => screen.onTick(null, ms / 1000);
	return result;
}

test("DOSBox Survival results, purchase deduction and three-way tie carry across rounds", () => {
	const suicide = { shots: 1, misses: 1, kills: -1 };
	const first = score([{ ...suicide, place: 3 }, { ...suicide, place: 2 }, {}]);
	assert.deepEqual(first.players.map(p => [p.roundStats.points, p.roundStats.profit]),
		[[0, 3000], [1, 4000], [2, 6000]]);
	first.players[0].overallStats.profit -= 1500;
	const second = score([{}, {}, {}], 0, 3, first.players.map(p => p.overallStats));
	assert.deepEqual(Array.from(second.view.roundRows, r => [r.name, r.rank]),
		[["c", 1], ["b", 1], ["a", 1]]);
	assert.deepEqual(second.players.map(p => [p.roundStats.points, p.overallStats.profit]),
		[[0, 5500], [0, 8000], [0, 10000]]);
	assert.deepEqual(Array.from(second.view.overallRows, r => [r.name, r.rank]),
		[["c", 1], ["b", 2], ["a", 3]]);
});

test("each scoring mode uses its Pascal statistic, including ratios and zero shots", () => {
	const players = [
		{ place: 3, shots: 2, misses: 0, kills: 1, damage: 300, headshots: 1 },
		{ place: 1, shots: 5, misses: 3, kills: 2, damage: 400, headshots: 2 },
		{ place: 2 }
	];
	for (const [mode, expected] of ["bca", "abc", "bac", "bac", "abc", "bac"].entries()) {
		const m = score(players, mode);
		assert.equal(Array.from(m.view.roundRows, r => r.name).join(""), expected);
		assert.equal(Array.from(m.view.overallRows, r => r.name).join(""), expected);
	}
});

test("tied leaders share the lower point award and the following rank skips a place", () => {
	const m = score([{ damage: 100 }, { damage: 100 }, {}], 3);
	assert.deepEqual(m.players.map(p => p.roundStats.points), [1, 1, 0]);
	assert.deepEqual(Array.from(m.view.roundRows, r => r.rank), [1, 1, 3]);
});

test("headshot, frag and damage income scale once under all economies", () => {
	for (const [i, expected] of [1900, 3801, 7602, 15204].entries()) {
		const m = score([{ headshots: 1, kills: 1, damage: 4 }, { place: 2 }], 0, i + 1);
		m.press("SPACE");
		m.tick(500);
		m.press("SPACE");
		assert.equal(m.players[0].overallStats.profit, expected);
	}
});

test("damage bars advance sequentially through both panels before queued Escape", () => {
	const m = score([{ damage: 100, shots: 2 }, { damage: 50, shots: 1, place: 2 }]);
	m.press("SPACE");
	m.tick(126);
	assert.equal(m.view.roundRows[0].barLength, 126);
	assert.equal(m.view.roundRows[1].started, false);
	m.tick(1);
	assert.equal(m.view.roundRows[0].percentText, "67%");
	assert.equal(m.view.roundRows[0].damPerShotText.trim(), "50.00");
	assert.equal(m.view.roundRows[1].started, true);
	m.tick(64);
	assert.equal(m.view.overallRows[0].barLength, 0);
	m.press("ESCAPE");
	m.tick(190);
	assert.equal(m.exits, 0);
	m.tick(1);
	assert.equal(m.exits, 1);
	assert.equal(m.view.overallRows[1].complete, true);
});

test("Most Frags preserves signed scores and valid records after two self-hits", () => {
	const hit = { kills: -1, shots: 1, misses: 1 };
	const m = score([hit, hit, {}], 2);
	assert.deepEqual(Array.from(m.view.roundRows, r => [r.name, r.rank]), [["c", 1], ["b", 2], ["a", 2]]);
	assert.deepEqual(m.players.map(({ name, overallStats: s }) => [name, s.kills, s.shots, s.points, s.profit]),
		[["a", -1, 1, 0, 3000], ["b", -1, 1, 0, 3000], ["c", 0, 0, 2, 6000]]);
});
