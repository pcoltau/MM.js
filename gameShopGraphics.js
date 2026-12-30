"use strict";

// TYPE.ETX stores the seven weapon classes, four equipment types and four variants.
function shopDescriptionType(definition) {
	const { class: kind, shots, dam } = definition;
	if (kind === "missile" && shots > 1) return 11;
	if (kind === "leap" && shots > 1) return 12;
	if (kind === "missile" && dam >= 60) return 13;
	if (kind === "nitro" && shots > 1) return 14;
	return ["missile", "roller", "leap", "nitro", "multishot", "piercing", "guiding",
		"armour", "shield", "parachute", "repair"].indexOf(kind);
}

// Preserve GetDamStr's spelling and manual hyphenation.
function shopDamageLabel(damage) {
	const ratings = [
		[120, "Immenesly po-", "werful."], [100, "Severely des-", "tructive."],
		[80, "Very damaging."], [60, "A serious", "threat."], [50, "Harmful and", "threatening."],
		[40, "Very harmful."], [30, "Harmful."], [25, "A little more", "damaging."],
		[20, "A little dama-", "ging."], [15, "Very little", "damaging."], [10, "Hardly any da-", "mage."]
	];
	return ratings.find(([threshold]) => damage >= threshold).slice(1);
}

function shopDescriptionLines(text) {
	// ReadDesc looks back from column 48 and includes the separating space.
	const lines = [];
	while (text.length >= 48) {
		const length = text.lastIndexOf(" ", 47) + 1 || 48;
		lines.push(text.slice(0, length));
		text = text.slice(length);
	}
	lines.push(text);
	return lines;
}

function createShopGraphics(assets, typeList) {
	const container = new createjs.Container();
	const c = GameColors;
	const foreground = new createjs.Container();
	container.visible = false;
	container.addChild(barAsShape(c.BLACK, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));

	// PURCHASE.PAS uses the top left of the 560 x 260 panel as its origin.
	const cx = Math.floor(GET_MAX_X / 2);
	const cy = Math.floor(GET_MAX_Y / 2);
	showPCX(assets, container, "frame.pcx", cx - 318, cy - 235, 636, 235);
	showPCX(assets, container, "frame.pcx", cx - 318, cy, 636, 235);
	const panel = new createjs.Container();
	panel.x = cx - 279;
	panel.y = cy - 199;
	container.addChild(panel);

	function caption(x, y, text, align = "left") {
		outTextXY(panel, c.DARKGRAY, text, x, y, align);
	}

	function label(x, y, text, color = c.WHITE, align = "left") {
		outTextXY(foreground, color, String(text), x, y, align);
	}

	function heading(x, text) {
		outTextXY(panel, c.BLACK, text, x + 1, 43);
		outTextXY(panel, c.WHITE, text, x, 42);
	}

	const title = "P U R C H A S E / S E L L   I T E M S";
	const halfWidth = title.length * 4 + 32;
	drawBox(assets, panel, c, 279 - halfWidth, -31, 279 + halfWidth, -11);
	caption(279, -24, title, "center");
	drawBox(assets, panel, c, 0, 0, 560, 260);
	drawBox(assets, panel, c, 0, 269, 560, 415);
	drawBox(assets, panel, c, 29, 420, 529, 436);
	caption(279, 424, "Press space for next player or ESC to continue game.", "center");

	drawFrame(panel, c, 270, 120, 290, 140);
	drawFrame(panel, c, 170, 14, 388, 24);
	caption(172, 6, "Name");
	caption(331, 6, "Balance");
	caption(10, 30, "Items for sale");
	caption(300, 30, "Inventory");
	caption(12, 246, "Press enter to buy item.");
	caption(303, 246, "Press enter to sell item.");
	drawFrame(panel, c, 10, 40, 260, 242);
	drawFrame(panel, c, 300, 40, 550, 222);
	drawFrame(panel, c, 300, 230, 550, 242);
	panel.addChild(barAsShape(c.DARKBLUE, 11, 41, 259, 50));
	panel.addChild(barAsShape(c.DARKBLUE, 301, 41, 549, 50));
	heading(12, "Item");
	heading(190, "#");
	heading(216, "Cost");
	heading(302, "Item");
	heading(479, "#");
	heading(499, "Value");
	caption(10, 277, "Description");
	caption(410, 277, "Technical data");
	drawFrame(panel, c, 10, 287, 400, 409);
	drawFrame(panel, c, 410, 287, 550, 409);
	panel.addChild(foreground);

	function drawRows(list, forSale, focused) {
		const { rows, top, selected } = list;
		const x = forSale ? 13 : 303;
		rows.slice(top, top + list.size).forEach((row, i) => {
			const y = 53 + i * 10;
			if (focused && top + i === selected) {
				foreground.addChild(barAsShape(c.DARKESTGREEN, x, y - 1, x + 244, y + 7));
			}
			const color = row.locked ? c.GRAY : c.WHITE;
			label(x, y, row.entry.definition.name, color);
			label(forSale ? 198 : 487, y, row.quantity, color, "right");
			label(forSale ? 248 : 539, y, row.price, color, "right");
			if (focused && i === 0 && top > 0) label(x + 237, y, "▲", c.LIGHTGRAY);
			if (focused && i === list.size - 1 && top + i + 1 < rows.length) label(x + 237, y, "▼", c.LIGHTGRAY);
		});
	}

	function details(row) {
		const y = 269;
		if (row.locked) {
			label(12, y + 22, "Unknown", c.LIGHTRED);
			label(412, y + 22, "Unknown", c.LIGHTRED);
			return;
		}
		const item = row.entry.definition;
		const type = typeList[shopDescriptionType(item)];
		label(12, y + 22, item.lname || item.name, c.BRIGHTGRAY);
		const lines = shopDescriptionLines(item.info1);
		lines.forEach((text, i) => label(20, y + 32 + i * 10, text));
		const typeY = y + 21 + (lines.length + 2) * 10;
		label(12, typeY, type.header, c.BRIGHTGRAY);
		shopDescriptionLines(type.desc).forEach((text, i) => label(20, typeY + 10 + i * 10, text));

		showPCX(assets, foreground, item.img, 415, y + 27, 49, 49);
		const border = new createjs.Shape();
		rectangle(border.graphics, c.DARKGRAY, 414, y + 26, 465, y + 76);
		foreground.addChild(border);
		if (row.entry.kind === "weapon") {
			label(470, y + 24, "Height:", c.BRIGHTGRAY);
			label(478, y + 34, item.height + " mm.");
			label(470, y + 46, "Weight:", c.BRIGHTGRAY);
			label(478, y + 56, item.weight + " kg.");
			label(470, y + 68, "Diameter:", c.BRIGHTGRAY);
			label(478, y + 78, item.diameter + " mm.");
			label(414, y + 90, "Warhead damage:", c.BRIGHTGRAY);
			shopDamageLabel(item.dam).forEach((text, i) => label(422, y + 100 + i * 10, text));
		} else if (row.entry.kind === "armour") {
			label(414, y + 84, "Armour class:", c.BRIGHTGRAY);
			label(422, y + 94, item.arm);
		} else if (row.entry.kind !== "parachute") {
			label(414, y + 84, "Prerequisite:", c.BRIGHTGRAY);
			label(422, y + 94, "Any armour.");
		}
	}

	// Widths and line breaks are fixed in PUR_MSG.PAS.
	const dialogs = {
		"full": [300, "There is no more room for this", "particular item.", "Don't you think you have enough? :)"],
		"equal-or-better-armour": [420, "You already have a better armour than that.",
			"If its broken then try to buy a Armour Repair Kit.", "Or you could just sell the old one."],
		"needs-armour": [320, "You need armour to buy this item.", "See item description for details."],
		"shield-without-armour": [260, "You need to either sell your", "mag.shield or buy some armour."],
		"confirm": [140, "Are all players", "finished (y/n)?"]
	};

	function dialog(key) {
		const [width, ...lines] = dialogs[key];
		const halfWidth = width / 2;
		const halfHeight = (lines.length + 1) * 5;
		drawBox(assets, foreground, c, 279 - halfWidth, 199 - halfHeight, 279 + halfWidth, 199 + halfHeight);
		lines.forEach((line, i) => {
			const y = 205 - halfHeight + i * 10;
			label(280, y + 1, line, c.BLACK, "center");
			label(279, y, line, c.WHITE, "center");
		});
	}

	function draw({ player, shop, inventory, buying, message, confirming }) {
		foreground.removeAllChildren();
		label(172, 16, player.name, player.color);
		label(387, 16, player.overallStats.profit, c.WHITE, "right");
		drawRows(shop, true, buying);
		drawRows(inventory, false, !buying);
		showPCX(assets, foreground, buying ? "r_arrow.pcx" : "l_arrow.pcx", 271, 121, 18, 18);
		const armour = inventory.rows.find(row => row.entry.kind === "armour")?.entry.definition;
		label(303, 233, armour ? armour.name : "No armour");
		if (armour) label(543, 233, player.armour + "/" + armour.arm, c.WHITE, "right");
		const active = buying ? shop : inventory;
		details(active.rows[active.selected]);
		if (message) dialog(message);
		if (confirming) dialog("confirm");
	}

	return { container, draw, clear: () => foreground.removeAllChildren() };
}
