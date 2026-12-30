"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { catalogue, assets, binary, context } = require("./loadGameData")();
const { wepList, itemList, typeList } = catalogue;

test("loads all weapons including the final guided missile", () => {
	assert.equal(wepList.length, 40);
	assert.equal(wepList[39].name, "GM x-5");
	assert.equal(wepList[39].qua, 3);
	assert.equal(wepList[39].exponimp, true);
});

test("loads the repair kit and all type descriptions", () => {
	assert.equal(itemList.length, 7);
	assert.equal(itemList[6].class, "repair");
	assert.equal(typeList.length, 15);
	assert.ok(typeList.every(type => type.header && type.desc));
});

test("trailing separators do not duplicate the final record", () => {
	const decoded = context.decodeFile(binary("item"));
	context.decodeFile = () => decoded + "\r\n\r\n";
	assert.deepEqual(context.readEncodedFile(null), itemList);
});

test("all catalogue illustrations have a single registered PNG", () => {
	for (const { img } of [...wepList, ...itemList]) {
		assert.equal(assets.filter(asset => asset.id === img).length, 1, img);
		assert.equal(binary(img).toString("hex", 0, 8), "89504e470d0a1a0a", img);
	}
});
