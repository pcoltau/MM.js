"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadGameData() {
	const context = vm.createContext({ gameEngine: {} });
	function load(file) {
		vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
	}
	load("assets.js");
	load("readfile.js");
	const assets = context.gameEngine.assets;
	function binary(id) {
		const asset = assets.find(entry => entry.id === id);
		return fs.readFileSync(path.join(__dirname, "..", asset.src));
	}
	const catalogue = {
		wepList: context.readEncodedFile(binary("wep")),
		itemList: context.readEncodedFile(binary("item")),
		typeList: context.readEncodedTypeFile(binary("type"))
	};
	return { catalogue, assets, binary, context, load };
}

module.exports = loadGameData;
