"use strict";

// Entries identify catalogue records, never positions in a scrolling list.
function createShopTransactions({ wepList, itemList }) {
	const weapons = wepList.map((definition, index) => ({ kind: "weapon", index, definition }));
	const items = itemList.map((definition, index) => ({ kind: definition.class, index, definition }));
	const armour = items.filter(entry => entry.kind === "armour");
	const shield = items.find(entry => entry.kind === "shield");
	const parachute = items.find(entry => entry.kind === "parachute");
	const shopEntries = weapons.slice(1).concat(items);

	function equippedArmour(player) {
		// ArmourTypes starts at 1 for Light and reserves 0 for NoArmour.
		return armour[player.armourment - 1];
	}

	function getInventoryEntries(player) {
		const entries = player.weaponList.map(weapon => weapons[weapon.weaponIndex]);
		const equipped = equippedArmour(player);
		if (equipped) entries.push(equipped);
		if (player.shield) entries.push(shield);
		if (player.parachutes > 0) entries.push(parachute);
		return entries;
	}

	function getPurchasePrice(player, entry) {
		if (entry.kind === "repair") {
			const equipped = equippedArmour(player);
			return equipped ? Math.floor(equipped.definition.cost / 3) : 0;
		}
		return entry.definition.cost;
	}

	function getResalePrice(player, entry) {
		const { cost, qua, arm } = entry.definition;
		switch (entry.kind) {
			case "weapon": return Math.round(cost / (2 * qua));
			case "armour": return Math.round(cost * player.armour / (2 * arm));
			case "shield":
			case "parachute": return Math.floor(cost / 2);
			default: return 0;
		}
	}

	function weaponSlot(player, entry) {
		return player.weaponList.findIndex(weapon => weapon.weaponIndex === entry.index);
	}

	function reject(reason) {
		return { ok: false, reason };
	}

	function buyItem(player, entry, waitForWarning = false) {
		if (!shopEntries.includes(entry)) return reject("not-for-sale");
		const price = getPurchasePrice(player, entry);
		if (price > player.overallStats.profit) return reject("insufficient-funds");

		const equipped = equippedArmour(player);
		switch (entry.kind) {
			case "weapon": {
				const slot = weaponSlot(player, entry);
				const ammo = entry.definition.qua + (slot < 0 ? 0 : player.weaponList[slot].ammo);
				// IncAmmo calls FilledMsg but leaves BuyItem's Succes flag set.
				if (ammo > 99) {
					if (waitForWarning) return { warning: "full" };
					break;
				}
				if (slot >= 0) {
					player.weaponList[slot].ammo = ammo;
				} else {
					// Keep the selected weapon even when inserting before it.
					let position = player.weaponList.findIndex(w => w.weaponIndex > entry.index);
					if (position < 0) position = player.weaponList.length;
					player.weaponList.splice(position, 0, { weaponIndex: entry.index, ammo });
					if (position <= player.currentWep) player.currentWep++;
				}
				break;
			}
			case "armour": {
				const tier = armour.indexOf(entry) + 1;
				if (tier < player.armourment ||
					(tier === player.armourment && player.armour >= entry.definition.arm)) {
					return reject("equal-or-better-armour");
				}
				player.armourment = tier;
				player.armour = entry.definition.arm;
				break;
			}
			case "shield":
				if (!equipped) return reject("needs-armour");
				if (player.shield) return reject("already-equipped");
				player.shield = true;
				break;
			case "parachute":
				if (player.parachutes >= 9) return reject("full");
				player.parachutes++;
				break;
			case "repair": {
				if (!equipped) return reject("needs-armour");
				const restored = Math.floor((equipped.definition.arm - player.armour) / 2);
				if (player.armour >= equipped.definition.arm) return reject("no-repair-needed");
				player.armour += restored;
				break;
			}
			default: return reject("not-for-sale");
		}
		player.overallStats.profit -= price;
		return { ok: true, price };
	}

	function sellItem(player, entry) {
		if (!getInventoryEntries(player).includes(entry)) return reject("not-owned");
		let price = getResalePrice(player, entry);
		switch (entry.kind) {
			case "weapon": {
				const slot = weaponSlot(player, entry);
				const weapon = player.weaponList[slot];
				if (entry.index === 0 || weapon.ammo < 0) return reject("permanent");
				weapon.ammo--;
				if (weapon.ammo === 0) {
					player.weaponList.splice(slot, 1);
					// RemoveWep shifts before pricing. The last Pascal slot retains its old data.
					const shifted = player.weaponList[slot];
					if (shifted) price = getResalePrice(player, weapons[shifted.weaponIndex]);
					if (slot <= player.currentWep) player.currentWep--;
				}
				break;
			}
			case "armour":
				player.armour = 0;
				player.armourment = ArmourTypes.NoArmour;
				break;
			case "shield":
				player.shield = false;
				break;
			case "parachute":
				player.parachutes--;
				break;
			default: return reject("not-owned");
		}
		player.overallStats.profit += price;
		return { ok: true, price };
	}

	function canLeaveShop(player) {
		return !player.shield || !!equippedArmour(player);
	}

	return { shopEntries, getInventoryEntries, getPurchasePrice, getResalePrice, buyItem, sellItem, canLeaveShop };
}
