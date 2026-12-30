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

function shopDamageLabel(damage) {
	const ratings = [
		[120, "Immensely powerful"], [100, "Severely destructive"], [80, "Very damaging"],
		[60, "A serious threat"], [50, "Harmful and threatening"], [40, "Very harmful"],
		[30, "Harmful"], [25, "A little more damaging"], [20, "A little damaging"],
		[15, "Very little damage"], [0, "Hardly any damage"]
	];
	return ratings.find(([threshold]) => damage >= threshold)[1];
}

function createShopGraphics(assets, typeList) {
	const container = new createjs.Container();
	const c = GameColors;
	const foreground = new createjs.Container();
	container.visible = false;
	container.addChild(barAsShape(c.BLACK, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));

	function box(layer, x, y, width, height) {
		drawBox(assets, layer, c, x, y, x + width, y + height, true);
	}

	function label(x, y, text, color = c.WHITE, align = "left", layer = foreground) {
		outTextXY(layer, color, String(text), x, y, align);
	}

	function frame(x, y, width, height) {
		drawFrame(container, c, x, y, x + width, y + height);
	}

	// Only the changing contents are rebuilt on navigation.
	box(container, 226, 20, 348, 22);
	label(400, 27, "P U R C H A S E / S E L L   I T E M S", c.DARKGRAY, "center", container);
	box(container, 80, 52, 640, 310);
	frame(253, 62, 294, 19);
	frame(415, 308, 292, 22);
	box(container, 80, 372, 640, 166);
	frame(93, 393, 440, 135);
	frame(543, 393, 164, 135);
	label(94, 379, "Description", c.DARKGRAY, "left", container);
	label(544, 379, "Technical data", c.DARKGRAY, "left", container);
	box(container, 120, 548, 560, 24);
	label(400, 556, "Space  Next player      Esc  Continue game", c.DARKGRAY, "center", container);

	function column(x, title, price, rows, action) {
		label(x, 89, title, c.DARKGRAY, "left", container);
		frame(x, 103, 292, 19 + rows * 11);
		container.addChild(barAsShape(c.DARKBLUE, x + 1, 104, x + 291, 118));
		label(x + 6, 107, "Item", c.WHITE, "left", container);
		label(x + 211, 107, "Qty", c.WHITE, "right", container);
		label(x + 285, 107, price, c.WHITE, "right", container);
		label(x + 146, 343, action, c.DARKGRAY, "center", container);
	}
	column(93, "Items for sale", "Cost", 19, "Enter  Buy item");
	column(415, "Inventory", "Value", 17, "Enter  Sell item");
	container.addChild(foreground);

	function drawRows(x, list, focused) {
		const { rows, top, selected } = list;
		label(x + 287, 89, (selected + 1) + " / " + rows.length, c.DARKGRAY, "right");
		rows.slice(top, top + list.size).forEach((row, i) => {
			const y = 121 + i * 11;
			const active = focused && top + i === selected;
			if (active) foreground.addChild(barAsShape(c.DARKESTGREEN, x + 2, y - 1, x + 290, y + 9));
			const color = row.locked ? (active ? c.BRIGHTGRAY : c.GRAY) : c.WHITE;
			label(x + 6, y, row.entry.definition.name, color);
			label(x + 211, y, row.quantity, color, "right");
			label(x + 285, y, "$" + row.price, color, "right");
		});
	}

	function paragraph(x, y, text, width) {
		const body = outTextXYAsText(c.WHITE, text, x, y);
		body.lineWidth = width;
		body.lineHeight = 13;
		foreground.addChild(body);
		return y + Math.ceil(body.getMeasuredHeight() * body.scaleY);
	}

	function details(row) {
		if (row.locked) {
			label(101, 401, "Unknown", c.LIGHTRED);
			label(551, 401, "Unknown", c.LIGHTRED);
			return;
		}
		const item = row.entry.definition;
		const type = typeList[shopDescriptionType(item)];
		label(101, 401, item.lname || item.name, c.BRIGHTGRAY);
		const y = paragraph(101, 415, item.info1, 424) + 5;
		label(101, y, type.header, c.BRIGHTGRAY);
		paragraph(101, y + 13, type.desc, 424);
		showPCX(assets, foreground, item.img, 551, 401, 49, 49);
		if (row.entry.kind === "weapon") {
			label(610, 401, "Height", c.BRIGHTGRAY);
			label(610, 413, item.height + " mm");
			label(610, 428, "Weight", c.BRIGHTGRAY);
			label(610, 440, item.weight + " kg");
			label(551, 456, "Diameter", c.BRIGHTGRAY);
			label(700, 456, item.diameter + " mm", c.WHITE, "right");
			label(551, 477, "Warhead damage", c.BRIGHTGRAY);
			paragraph(551, 491, shopDamageLabel(item.dam), 148);
		} else if (row.entry.kind === "armour") {
			label(551, 462, "Armour class", c.BRIGHTGRAY);
			label(551, 478, item.arm);
		} else if (row.entry.kind !== "parachute") {
			label(551, 462, "Prerequisite", c.BRIGHTGRAY);
			label(551, 478, "Any armour");
		}
	}

	function draw({ player, shop, inventory, buying, message, confirming }) {
		foreground.removeAllChildren();
		foreground.addChild(barAsShape(player.color, 261, 67, 270, 76));
		label(278, 68, player.name);
		label(540, 68, "$" + player.overallStats.profit, c.WHITE, "right");
		drawRows(93, shop, buying);
		drawRows(415, inventory, !buying);
		label(400, 207, buying ? "<<" : ">>", c.DARKGRAY, "center");
		const armour = inventory.rows.find(row => row.entry.kind === "armour")?.entry.definition;
		label(421, 315, armour ? armour.name : "No armour");
		if (armour) label(700, 315, player.armour + "/" + armour.arm, c.WHITE, "right");
		const active = buying ? shop : inventory;
		details(active.rows[active.selected]);
		if (message || confirming) {
			foreground.addChild(barAsShape("rgba(0,0,0,0.55)", 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
			box(foreground, 190, 263, 420, 68);
			label(400, 280, message || "Are all players finished?", c.BLACK, "center");
			label(400, 303, confirming ? "Y  Continue      N  Back" : "Press any key", c.DARKGRAY, "center");
		}
	}

	return { container, draw };
}
