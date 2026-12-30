"use strict";

// The Pause unit is absent from the source distribution. Labels and geometry
// follow the supplied executable, including its spelling and disabled P key.
function createPauseScreen(graphics, passDisabled, resume, massKill, endGame) {
	const entries = ["Continue", "Mass kill", "Controls", "End game"];
	const controls = [
		"Up     : Increase Power, rough (+25)",
		"Down   : Decrease Power, rough (-25)",
		"Left   : Adjust Angle, rough (4 deg. left)",
		"Right  : Adjust Angle, rough (4 deg. right)",
		"Num 8  : Increase power, fine (+1)",
		"Num 2  : Decrease power, fine (-1)",
		"Num 4  : Adjust Angle, fine (1 deg. left)",
		"Num 6  : Adjust Angle, fine (1 deg. right)",
		"Home   : Full Power",
		"End    : No Power",
		"Pg Up  : Change Weapon (previus)",
		"Pg Down: Change Weapon (next)",
		"Tab    : Weaponslist",
		"Space  : Fire Weapon",
		passDisabled ? "P      : Pass turn to next pla.(disabled)." : "P      : Pass turn to next player.",
		"Esc    : Pause/Quit"
	];
	const pageSize = 9;
	let selected, top, reading;
	return { container: graphics.container, show, onKeyDown };

	function show() {
		selected = 0;
		reading = false;
		graphics.container.visible = true;
		graphics.menu(entries, selected);
	}

	function close(action) {
		graphics.container.visible = false;
		action();
	}

	function onKeyDown(key) {
		if (key === Keys.ESCAPE) return close(resume);
		const up = key === Keys.UP_ARROW || key === Keys.NUMPAD_8;
		const down = key === Keys.DOWN_ARROW || key === Keys.NUMPAD_2;
		if (reading) {
			if (!up && !down) return;
			top = Math.max(0, Math.min(controls.length - pageSize, top + (up ? -1 : 1)));
		} else if (up || down) {
			selected = (selected + (up ? -1 : 1) + entries.length) % entries.length;
			return graphics.menu(entries, selected);
		} else if (key === Keys.ENTER) {
			if (selected === 0) return close(resume);
			if (selected === 1) return close(massKill);
			if (selected === 3) return close(endGame);
			reading = true;
			top = 0;
		} else return;
		graphics.controls(controls.slice(top, top + pageSize), top > 0, top + pageSize < controls.length);
	}
}

function createPauseGraphics(assets) {
	const container = new createjs.Container();
	container.visible = false;
	const c = GameColors;
	const cx = SCREEN_WIDTH_CENTER;
	const y = SCREEN_HEIGHT_CENTER - 70;
	return { container, menu, controls };

	function menu(entries, selected) {
		container.removeAllChildren();
		drawBox(assets, container, c, cx - 59, y, cx + 60, y + 139);
		drawFrame(container, c, cx - 49, y + 20, cx + 50, y + 129);
		outTextXY(container, c.DARKGRAY, "Pause", cx, y + 7, "center");
		const barY = y + 39 + selected * 20;
		container.addChild(barAsShape(c.DARKESTGREEN, cx - 46, barY, cx + 47, barY + 12));
		entries.forEach((text, i) => outTextXY(container, c.WHITE, text, cx, y + 41 + i * 20, "center", c.BLACK));
	}

	function controls(rows, above, below) {
		container.removeAllChildren();
		const x = cx - 185;
		drawBox(assets, container, c, x, y, x + 370, y + 117);
		outTextXY(container, c.DARKGRAY, "Controls:", x + 3, y + 4);
		drawFrame(container, c, x + 8, y + 18, x + 362, y + 110);
		rows.forEach((text, i) => {
			const rowY = y + 19 + i * 10;
			if (i % 2) container.addChild(barAsShape(c.DARKGRAY, x + 9, rowY, x + 361, rowY + 9));
			outTextXY(container, c.WHITE, text, x + 10, rowY + 1);
		});
		if (above) arrow(x + 357, y + 21, 1);
		if (below) arrow(x + 357, y + 106, -1);
	}

	function arrow(x, tip, direction) {
		const shape = new createjs.Shape();
		shape.graphics.beginFill(c.LIGHTGRAY);
		for (let i = 0; i < 4; i++) {
			const row = tip + i * direction;
			shape.graphics.drawRect(x - i, row, 2 * i + 1, 1);
		}
		shape.graphics.endFill();
		container.addChild(shape);
	}
}

// DOSBox destroys the remaining tanks in player order, without crediting
// a shot, altering their tied places or consuming armour.
function createMassKill(players, graphics, landTop, wind, playSound) {
	const survivors = players.filter(p => p.maxPower > 0);
	let explosion;
	let elapsed = 0;
	return function advance(ms) {
		elapsed += ms;
		while (elapsed >= 4) {
			if (!explosion) {
				const player = survivors.shift();
				player.power = player.maxPower = 0;
				explosion = createTankExplosion(graphics, landTop, player, wind, playSound);
			}
			elapsed -= 4;
			if (explosion.step()) {
				explosion = null;
				if (!survivors.length) return true;
			}
		}
		return false;
	};
}
