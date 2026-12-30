"use strict";

function createShopScreen(graphics, transactions, playSound = () => {}) {
	const { shopEntries, getInventoryEntries, getPurchasePrice, getResalePrice,
		buyItem, sellItem, canLeaveShop } = transactions;
	// PURCHASE.PAS only opens a modal for these three purchase failures.
	const messages = ["full", "equal-or-better-armour", "needs-armour"];
	let players, current, onDone, pendingPack;
	let shop, inventory, buying, message, confirming;

	function showFrame() {
		graphics.clear();
		graphics.container.visible = true;
	}

	function show(playerList, done) {
		players = playerList;
		onDone = done;
		graphics.container.visible = true;
		selectPlayer(0);
	}

	function hide() {
		graphics.container.visible = false;
		onDone = null;
	}

	function selectPlayer(index) {
		current = index;
		pendingPack = null;
		buying = true;
		message = null;
		confirming = false;
		shop = { selected: 0, top: 0, size: 19 };
		inventory = { selected: 0, top: 0, size: 17 };
		refresh();
	}

	function move(list, index) {
		list.selected = Math.max(0, Math.min(index, list.rows.length - 1));
		const lastTop = Math.max(0, list.rows.length - list.size);
		list.top = Math.min(lastTop, list.selected, Math.max(list.top, list.selected - list.size + 1));
	}

	function refresh() {
		const player = players[current];
		shop.rows = shopEntries.map(entry => {
			const price = getPurchasePrice(player, entry);
			return { entry, price, quantity: entry.definition.qua ?? 1, locked: price > player.overallStats.profit };
		});
		inventory.rows = getInventoryEntries(player).map((entry, index) => {
			let quantity = 1;
			if (entry.kind === "weapon") {
				const ammo = player.weaponList[index].ammo;
				quantity = ammo < 0 ? 99 : ammo;
			} else if (entry.kind === "parachute") {
				quantity = player.parachutes;
			}
			return { entry, price: getResalePrice(player, entry), quantity };
		});
		move(inventory, inventory.selected);
		draw();
	}

	function draw() {
		graphics.draw({ player: players[current], shop, inventory, buying, message, confirming });
	}

	function onKeyDown(stage, key) {
		if (!graphics.container.visible || !onDone) return;
		if (message) {
			message = null;
			if (pendingPack) {
				buyItem(players[current], pendingPack);
				pendingPack = null;
				playSound(450, 2);
				refresh();
				return;
			}
			draw();
			return;
		}
		if (confirming) {
			if (key === Keys.KEY_Y) {
				const done = onDone;
				onDone = null;
				confirming = false;
				draw();
				done();
			} else if (key === Keys.KEY_N || key === Keys.ESCAPE) {
				confirming = false;
				draw();
			}
			return;
		}
		const player = players[current];
		const list = buying ? shop : inventory;
		switch (key) {
			case Keys.UP_ARROW:
			case Keys.DOWN_ARROW:
				move(list, list.selected + (key === Keys.UP_ARROW ? -1 : 1));
				playSound(400, 2);
				break;
			case Keys.PAGE_UP:
			case Keys.PAGE_DOWN:
				move(list, list.selected + (key === Keys.PAGE_UP ? -list.size : list.size));
				playSound(450, 2);
				break;
			case Keys.HOME: move(list, 0); break;
			case Keys.END: move(list, list.rows.length - 1); break;
			case Keys.LEFT_ARROW: buying = true; break;
			case Keys.RIGHT_ARROW: buying = false; break;
			case Keys.ENTER: {
				const entry = list.rows[list.selected].entry;
				const result = buying ? buyItem(player, entry, true) : sellItem(player, entry);
				if (result.warning) {
					pendingPack = entry;
					message = result.warning;
					break;
				}
				if (result.ok) {
					playSound(450, 2);
					refresh();
					return;
				}
				if (messages.includes(result.reason)) message = result.reason;
				break;
			}
			case Keys.SPACE:
			case Keys.ESCAPE:
				if (!canLeaveShop(player)) {
					message = "shield-without-armour";
				} else if (key === Keys.SPACE) {
					selectPlayer((current + 1) % players.length);
					return;
				} else {
					confirming = true;
				}
				break;
			default: return;
		}
		draw();
	}

	return { container: graphics.container, showFrame, show, hide, onKeyDown };
}
