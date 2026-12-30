"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { catalogue, load, context } = require("./loadGameData")();
load("global.js");
load("gameShopTransactions.js");
const shop = context.createShopTransactions(catalogue);
const { shopEntries, buyItem, sellItem, getInventoryEntries, canLeaveShop } = shop;
const [largeMortar, missile] = shopEntries;
const [light, medium, heavy, titanium] = shopEntries.filter(e => e.kind === "armour");
const shield = shopEntries.find(e => e.kind === "shield");
const parachute = shopEntries.find(e => e.kind === "parachute");
const repair = shopEntries.find(e => e.kind === "repair");

function player(profit = 20000) {
	return {
		overallStats: { profit }, roundStats: { profit: 500 },
		weaponList: [{ weaponIndex: 0, ammo: -1 }], currentWep: 0,
		armourment: 0, armour: 0, shield: false, parachutes: 0
	};
}

function rejected(p, action, entry, reason) {
	const before = structuredClone(p);
	const result = action(p, entry);
	assert.equal(result.ok, false);
	assert.equal(result.reason, reason);
	assert.deepEqual(structuredClone(p), before);
}

test("39 purchasable weapons precede seven items in file order", () => {
	assert.equal(shopEntries.length, 46);
	assert.equal(shopEntries[38].definition.name, "GM x-5");
	assert.equal(shopEntries[39], light);
	assert.equal(shopEntries[45], repair);
	assert.deepEqual(Array.from(shopEntries, e => e.definition),
		[...catalogue.wepList.slice(1), ...catalogue.itemList]);
});

test("permanent mortar cannot be bought or sold", () => {
	const p = player();
	const [mortar] = getInventoryEntries(p);
	rejected(p, buyItem, mortar, "not-for-sale");
	rejected(p, sellItem, mortar, "permanent");
});

test("exact balance buys a pack and leaves round earnings untouched", () => {
	const p = player(1500);
	assert.equal(buyItem(p, largeMortar).price, 1500);
	assert.equal(p.overallStats.profit, 0);
	assert.equal(p.roundStats.profit, 500);
	assert.equal(p.weaponList[1].ammo, 3);
});

test("unaffordable purchases leave funds and inventory untouched", () => {
	const p = player(799);
	for (const entry of [missile, light, parachute]) rejected(p, buyItem, entry, "insufficient-funds");
});

test("weapons insert in order and preserve the current selection", () => {
	const p = player();
	buyItem(p, missile);
	p.currentWep = 1;
	buyItem(p, largeMortar);
	assert.deepEqual(p.weaponList.map(w => w.weaponIndex), [0, 1, 2]);
	assert.equal(p.currentWep, 2);
});

test("ammunition stacks to 99 but packs cannot partially fit", () => {
	const p = player();
	buyItem(p, largeMortar);
	p.weaponList[1].ammo = 96;
	buyItem(p, largeMortar);
	assert.equal(p.weaponList.length, 2);
	assert.equal(p.weaponList[1].ammo, 99);
	p.weaponList[1].ammo = 97;
	assert.equal(buyItem(p, largeMortar).price, 1500);
	assert.equal(p.weaponList[1].ammo, 97);
	assert.equal(p.overallStats.profit, 15500);
});

test("last round refunds the shifted weapon or the old final slot", () => {
	const p = player();
	buyItem(p, largeMortar);
	buyItem(p, missile);
	p.currentWep = 2;
	for (const price of [250, 250, 400]) assert.equal(sellItem(p, largeMortar).price, price);
	assert.equal(p.overallStats.profit, 18600);
	assert.equal(p.currentWep, 1);
	assert.equal(p.weaponList[1].weaponIndex, 2);
	rejected(p, sellItem, largeMortar, "not-owned");
	assert.equal(sellItem(p, missile).price, 400);
	assert.equal(p.currentWep, 0);
});

test("all finite weapons round-trip using their own pack sizes and prices", () => {
	for (const entry of shopEntries.filter(e => e.kind === "weapon")) {
		const p = player(100000);
		const { cost, qua } = entry.definition;
		assert.ok(buyItem(p, entry).ok);
		assert.equal(p.weaponList[1].ammo, qua);
		for (let i = 0; i < qua; i++) assert.ok(sellItem(p, entry).ok);
		assert.equal(p.overallStats.profit, 100000 - cost + qua * Math.round(cost / (2 * qua)));
		assert.equal(p.weaponList.length, 1);
	}
});

test("upgrading replaces armour at full cost", () => {
	const p = player();
	buyItem(p, light);
	buyItem(p, heavy);
	assert.equal(p.armourment, 3);
	assert.equal(p.armour, 1000);
	assert.equal(p.overallStats.profit, 14500);
	rejected(p, sellItem, light, "not-owned");
});

test("full same-tier armour and downgrades are rejected", () => {
	const p = player();
	buyItem(p, heavy);
	rejected(p, buyItem, heavy, "equal-or-better-armour");
	p.armour = 10;
	rejected(p, buyItem, medium, "equal-or-better-armour");
});

test("repurchasing damaged armour restores its full capacity", () => {
	const p = player();
	buyItem(p, medium);
	p.armour = 123;
	buyItem(p, medium);
	assert.equal(p.armour, 500);
	assert.equal(p.overallStats.profit, 15000);
});

test("resale scales with remaining armour", () => {
	const p = player();
	buyItem(p, heavy);
	p.armour = 750;
	assert.equal(shop.getResalePrice(p, heavy), 1500);
	assert.equal(sellItem(p, heavy).price, 1500);
	assert.equal(p.overallStats.profit, 17500);
	assert.equal(p.armourment, 0);
	assert.equal(p.armour, 0);
});

test("shield requires armour and cannot be duplicated", () => {
	const p = player();
	rejected(p, buyItem, shield, "needs-armour");
	buyItem(p, light);
	buyItem(p, shield);
	assert.equal(p.shield, true);
	rejected(p, buyItem, shield, "already-equipped");
});

test("shield without armour blocks leaving until replacement or sale", () => {
	const p = player();
	buyItem(p, light);
	buyItem(p, shield);
	sellItem(p, light);
	assert.equal(canLeaveShop(p), false);
	buyItem(p, medium);
	assert.equal(canLeaveShop(p), true);
	sellItem(p, medium);
	assert.equal(sellItem(p, shield).price, 2500);
	assert.equal(canLeaveShop(p), true);
	rejected(p, sellItem, shield, "not-owned");
});

test("nine parachutes share one inventory row and sell individually", () => {
	const p = player();
	for (let i = 0; i < 9; i++) buyItem(p, parachute);
	assert.equal(p.parachutes, 9);
	assert.equal(getInventoryEntries(p).length, 2);
	rejected(p, buyItem, parachute, "full");
	for (let i = 0; i < 9; i++) assert.equal(sellItem(p, parachute).price, 500);
	assert.equal(p.overallStats.profit, 15500);
	assert.equal(getInventoryEntries(p).length, 1);
	rejected(p, sellItem, parachute, "not-owned");
});

test("repair prices are per player and never change shared definitions", () => {
	const first = player();
	buyItem(first, light);
	for (const [tier, price] of [[medium, 833], [heavy, 1333], [titanium, 2333]]) {
		const other = player();
		buyItem(other, tier);
		assert.equal(shop.getPurchasePrice(other, repair), price);
		assert.equal(shop.getPurchasePrice(first, repair), 500);
	}
	assert.equal(repair.definition.cost, 0);
});

test("a repair restores half the missing points rounded down and is consumed", () => {
	const p = player();
	buyItem(p, medium);
	p.armour = 101;
	assert.equal(buyItem(p, repair).price, 833);
	assert.equal(p.armour, 300);
	assert.equal(p.overallStats.profit, 16667);
	assert.equal(getInventoryEntries(p).includes(repair), false);
});

test("repair charges at one missing point but skips full or absent armour", () => {
	const p = player();
	rejected(p, buyItem, repair, "needs-armour");
	buyItem(p, light);
	rejected(p, buyItem, repair, "no-repair-needed");
	p.armour--;
	assert.equal(buyItem(p, repair).price, 500);
	assert.equal(p.armour, 199);
	assert.equal(p.overallStats.profit, 18000);
});

test("repair affordability uses the current armour price", () => {
	const p = player(1999);
	buyItem(p, light);
	p.armour = 50;
	rejected(p, buyItem, repair, "insufficient-funds");
});

test("inventory lists weapons, armour, shield and parachutes in display order", () => {
	const p = player();
	for (const entry of [parachute, light, shield, missile, largeMortar]) {
		assert.ok(buyItem(p, entry).ok);
	}
	const [mortar, ...purchases] = getInventoryEntries(p);
	assert.equal(mortar.definition.name, "Mortar");
	assert.deepEqual(purchases, [largeMortar, missile, light, shield, parachute]);
});

test("zero durability with a retained armour tier permits shield and repair", () => {
	const p = player();
	buyItem(p, light);
	p.armour = 0;
	assert.equal(buyItem(p, shield).ok, true);
	assert.equal(canLeaveShop(p), true);
	assert.equal(buyItem(p, repair).ok, true);
	assert.equal(p.armour, 100);
});
