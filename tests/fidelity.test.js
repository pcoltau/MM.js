"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const loadGameData = require("./loadGameData");
const root = path.join(__dirname, "..");

test("game catalogues match the original encoded files", () => {
	for (const file of ["ITEM.ETX", "TYPE.ETX", "WEP.ETX"]) {
		assert.ok(fs.readFileSync(path.join(root, "data", file))
			.equals(fs.readFileSync(path.join(root, "original-source", file))), file);
	}
});

test("each original PCX has a PNG with the same dimensions", () => {
	const folder = path.join(root, "original-source", "Gfx");
	const files = fs.readdirSync(folder).filter(file => /\.pcx$/i.test(file));
	assert.equal(files.length, 33);
	for (const file of files) {
		const pcx = fs.readFileSync(path.join(folder, file));
		const png = fs.readFileSync(path.join(root, "gfx", file.slice(0, -4) + ".png"));
		assert.equal(png.readUInt32BE(16), pcx.readUInt16LE(8) - pcx.readUInt16LE(4) + 1, file);
		assert.equal(png.readUInt32BE(20), pcx.readUInt16LE(10) - pcx.readUInt16LE(6) + 1, file);
	}
});

test("all 40 weapons resolve with the expected projectile and leap counts on flat terrain", () => {
	const { load, context, catalogue } = loadGameData();
	for (const file of ["global", "colors", "lib/keyboard-codes", "gameFCannon"]) load(file + ".js");
	context.gameEngine.isKeyDown = {};
	context.Math = Object.assign(Object.create(Math), { random: () => 0.4 });
	const graphics = {
		isGround: (x, y) => y >= 300,
		drawShot() {}, drawExplosionCircle() {}, clearExplosionCircle() {}, updateGameImage() {},
		showGuidance() {}, updateGuidance() {}, hideGuidance() {}
	};
	assert.equal(catalogue.wepList.length, 40);
	for (const weapon of catalogue.wepList) {
		const player = { posX: 100, posY: 299, angle: Math.PI / 4, power: 325, maxPower: 1000 };
		let result;
		const shot = context.fireCannon({ ...weapon }, [player], 0, 0, Array(800).fill(300),
			graphics, (holes, shots) => { result = shots; }, { fastShot: true });
		for (let i = 0; i < 600 && !result; i++) shot.onTick(null, 0.1);
		assert.ok(result, weapon.name);
		// Fcannon.pas uses Shots for guidance level and detonates overpowered nitro at launch.
		const single = weapon.class === "guiding" || (weapon.class === "nitro" && weapon.dam * 0.5 > 25);
		assert.equal(result.length, single ? 1 : weapon.shots, weapon.name);
		for (const leaps of result) {
			assert.equal(leaps.length, weapon.leaps || 1, weapon.name);
			for (const impact of leaps) assert.ok(Number.isFinite(impact.px + impact.py), weapon.name);
		}
	}
});
