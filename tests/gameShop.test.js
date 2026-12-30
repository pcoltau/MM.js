"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { load, context, catalogue } = require("./loadGameData")();
for (const path of ["global.js", "lib/keyboard-codes.js", "gameShopTransactions.js", "gameShopGraphics.js", "gameShop.js"]) {
	load(path);
}
const transactions = context.createShopTransactions(catalogue);

function fixture() {
	const players = [15000, 800].map(profit => ({
		overallStats: { profit }, weaponList: [{ weaponIndex: 0, ammo: -1 }],
		currentWep: 0, armourment: 0, armour: 0, shield: false, parachutes: 0
	}));
	const sounds = [];
	const ui = { container: {}, draw(view) { this.view = view; }, sounds, players, exits: 0 };
	const screen = context.createShopScreen(ui, transactions, (...args) => sounds.push(args));
	screen.show(players, () => { screen.hide(); ui.exits++; });
	ui.press = (...keys) => {
		for (const key of keys) {
			assert.ok(context.Keys[key], key);
			screen.onKeyDown(null, context.Keys[key]);
		}
	};
	return ui;
}

test("shop scrolls within 19 rows and stops at both ends", () => {
	const { press, view: { shop }, sounds } = fixture();
	press("UP_ARROW", "PAGE_DOWN");
	assert.equal(shop.selected, 19);
	assert.equal(shop.top, 1);
	assert.deepEqual(sounds, [[400, 2], [450, 2]]);
	press("END", "DOWN_ARROW");
	assert.equal(shop.selected, 45);
	assert.equal(shop.top, 27);
	press("PAGE_UP");
	assert.equal(shop.selected, 26);
	assert.equal(shop.top, 26);
	press("HOME");
	assert.equal(shop.top, 0);
});

test("buy and sell refresh prices, quantities and independent cursors", () => {
	const ui = fixture();
	ui.press("DOWN_ARROW", "ENTER", "RIGHT_ARROW", "END");
	assert.equal(ui.view.inventory.rows[1].quantity, 1);
	assert.equal(ui.view.inventory.rows[1].price, 400);
	ui.press("ENTER");
	assert.equal(ui.view.inventory.selected, 0);
	assert.equal(ui.view.inventory.rows.length, 1);
	assert.equal(ui.view.player.overallStats.profit, 14600);
	ui.press("LEFT_ARROW");
	assert.equal(ui.view.shop.selected, 1);
	assert.equal(ui.sounds.filter(([hz]) => hz === 450).length, 2);
});

test("inventory scrolls and clamps when selling the last visible row", () => {
	const ui = fixture();
	for (let i = 0; i < 18; i++) ui.players[0].weaponList.push({ weaponIndex: i + 1, ammo: 1 });
	ui.press("SPACE", "SPACE", "RIGHT_ARROW", "PAGE_DOWN");
	assert.equal(ui.view.inventory.selected, 17);
	assert.equal(ui.view.inventory.top, 1);
	ui.press("END", "ENTER");
	assert.equal(ui.view.inventory.selected, 17);
	assert.equal(ui.view.inventory.top, 1);
	ui.press("PAGE_UP");
	assert.equal(ui.view.inventory.selected, 0);
});

test("cycling players restores their purchases, resets focus and updates affordability", () => {
	const ui = fixture();
	ui.press("ENTER", "RIGHT_ARROW", "SPACE");
	assert.equal(ui.view.player, ui.players[1]);
	assert.equal(ui.view.buying, true);
	assert.equal(ui.view.shop.rows[0].locked, true);
	assert.equal(ui.view.shop.rows[1].locked, false);
	assert.equal(ui.view.inventory.rows.length, 1);
	ui.press("SPACE");
	assert.equal(ui.view.inventory.rows[1].quantity, 3);
	assert.equal(ui.view.player.overallStats.profit, 13500);
});

test("validation consumes the dismissal key without switching players", () => {
	const ui = fixture();
	ui.press("SPACE", "ENTER");
	assert.equal(ui.view.message, null);
	ui.press("END", "ENTER");
	assert.equal(ui.view.message, "needs-armour");
	assert.equal(ui.sounds.length, 0);
	ui.press("SPACE");
	assert.equal(ui.view.message, null);
	assert.equal(ui.view.player, ui.players[1]);
});

test("selling armour blocks both exits until the shield is sold", () => {
	const ui = fixture();
	Object.assign(ui.players[0], { armourment: 1, armour: 100, shield: true });
	ui.press("SPACE", "SPACE", "RIGHT_ARROW", "DOWN_ARROW", "ENTER");
	for (const key of ["SPACE", "ESCAPE"]) {
		ui.press(key);
		assert.match(ui.view.message, /shield/);
		assert.equal(ui.view.confirming, false);
		ui.press("ENTER");
	}
	ui.press("ENTER", "SPACE");
	assert.equal(ui.view.player, ui.players[1]);
});

test("confirmation is modal, cancels with N or Esc and finishes only once", () => {
	const ui = fixture();
	for (const cancel of ["KEY_N", "ESCAPE"]) {
		ui.press("ESCAPE", "ENTER", "SPACE");
		assert.equal(ui.view.confirming, true);
		assert.equal(ui.players[0].overallStats.profit, 15000);
		ui.press(cancel);
		assert.equal(ui.view.confirming, false);
	}
	ui.press("ESCAPE", "KEY_Y", "KEY_Y", "ENTER");
	assert.equal(ui.container.visible, false);
	assert.equal(ui.exits, 1);
	assert.equal(ui.players[0].overallStats.profit, 15000);
});

test("all definitions have matching description types including special warheads", () => {
	const types = new Set();
	for (const definition of [...catalogue.wepList, ...catalogue.itemList]) {
		const index = context.shopDescriptionType(definition);
		assert.ok(catalogue.typeList[index], definition.name);
		types.add(index);
	}
	assert.equal(types.size, 15);
	assert.equal(context.shopDescriptionType({ class: "missile", dam: 60, shots: 1 }), 13);
	assert.equal(context.shopDescriptionType({ class: "missile", dam: 60, shots: 2 }), 11);
});

test("FilledMsg waits for a key before charging for an overflowing pack", () => {
	const ui = fixture();
	const p = ui.players[0];
	ui.press("ENTER");
	p.weaponList[1].ammo = 99;
	ui.press("ENTER");
	assert.equal(ui.view.message, "full");
	assert.equal(p.overallStats.profit, 13500);
	ui.press("ENTER");
	assert.equal(ui.view.message, null);
	assert.equal(p.overallStats.profit, 12000);
	assert.equal(p.weaponList[1].ammo, 99);
	assert.deepEqual(ui.sounds, [[450, 2], [450, 2]]);
});
