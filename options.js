"use strict";

// PROGRAM.PAS CheckParam maps the four BGI modes to 2, 3, 4 and 6.
const videoModes = { 2: [640, 480], 3: [800, 600], 4: [1024, 768], 6: [1280, 1024] };
const optionsStorageKey = "mortarmayhem.options.v1";

function setVideoMode(canvas, mode) {
	[SCREEN_WIDTH, SCREEN_HEIGHT] = videoModes[mode];
	GET_MAX_X = SCREEN_WIDTH - 1;
	GET_MAX_Y = SCREEN_HEIGHT - 1;
	SCREEN_WIDTH_CENTER = Math.floor(GET_MAX_X / 2);
	SCREEN_HEIGHT_CENTER = Math.floor(GET_MAX_Y / 2);
	canvas.width = SCREEN_WIDTH;
	canvas.height = SCREEN_HEIGHT;
	canvas.style.width = `min(${SCREEN_WIDTH}px, 100vw, ${100 * SCREEN_WIDTH / SCREEN_HEIGHT}vh)`;
}

const optionRows = [
	["Start order", "StartOrder", [1, 2, 3, 4], ["Losers first", "Winners first", "Random", "By Playernumber"]],
	["1.Round start order", "FStartOrder", [true, false], ["Random", "By Playernumber"]],
	["Economy", "Economy", [1, 2, 3, 4], ["Poor", "Normal", "Rich", "Wealth"]],
	["Wind", "NoWind", [true, false]],
	["Tracers", "trace", [0, 1, 2], ["Off", "Gray", "Tank color"]],
	["Fast shot", "FastShot", [false, true]],
	["Comment delay", "CommentDelay", Array.from({ length: 21 }, (_, i) => i * 100)],
	['"Pass turn" button', "PBut", [true, false]],
	["Land Complexity", "LandComplex", Array.from({ length: 10 }, (_, i) => (i + 1) * 5)],
	["Land Smoothness", "LandSmooth", [4, 8, 12, 16], ["Alpine", "Mountainous", "Hilly", "Dunes"]],
	["Sound", "SoundOn", [false, true]],
	["Fading screens", "Fading", [false, true]],
	["Video Resolution", "Resolution", [2, 3, 4, 6]]
];

function optionText(row, value) {
	const [, key, values, labels] = row;
	if (key === "CommentDelay") return value ? (value / 1000).toFixed(1) + " sec." : "Off";
	if (key === "LandComplex") return value + " segments";
	if (key === "Resolution") return videoModes[value].join("x");
	return (labels || ["Off", "On"])[values.indexOf(value)];
}

// Keep setup and the original first-round flag outside the Options save.
function loadOptions(config) {
	let stored;
	try {
		stored = JSON.parse(localStorage.getItem(optionsStorageKey));
	} catch {
		// Storage may be blocked or the saved data may be invalid.
	}
	const settings = {};
	for (const [, key, values] of optionRows) {
		if (key === "FStartOrder") continue;
		let initial;
		if (key === "trace") {
			initial = !getConfigBool(config, "Tracers", true) ? 0 : getConfigBool(config, "TraceColAsTank", true) ? 2 : 1;
		} else {
			const read = typeof values[0] === "boolean" ? getConfigBool : getConfigInt;
			initial = read(config, key, values[0]);
		}
		settings[key] = values.includes(stored?.[key]) ? stored[key] : values.includes(initial) ? initial : values[0];
	}
	return settings;
}

function applyOptions(config, settings) {
	const { trace, ...values } = settings;
	Object.assign(config, values, { Tracers: trace !== 0, TraceColAsTank: trace === 2 });
}

function createOptions(graphics, config, resize, exit) {
	let saved = loadOptions(config);
	applyOptions(config, saved);
	let draft, selected, prompt, deadline;
	return { container: graphics.container, onShow, onKeyDown, onTick };

	function onShow() {
		selected = 0;
		prompt = null;
		draft = { ...saved, FStartOrder: getConfigBool(config, "FStartOrder", true) };
		syncFirstRound();
		draw();
	}

	function syncFirstRound() {
		if (draft.StartOrder >= 3) draft.FStartOrder = draft.StartOrder === 3;
	}

	function draw() {
		graphics.draw(optionRows.map(row => ({
			label: row[0], text: optionText(row, draft[row[1]]),
			disabled: row[1] === "FStartOrder" && draft.StartOrder >= 3
		})), selected, prompt);
	}

	function finish(keepMode) {
		if (!keepMode) {
			draft.Resolution = saved.Resolution;
			if (prompt === "keep") resize(saved.Resolution);
		}
		// DOSBox changes the displayed first-round choice but never writes it.
		delete draft.FStartOrder;
		saved = draft;
		applyOptions(config, saved);
		try {
			localStorage.setItem(optionsStorageKey, JSON.stringify(saved));
		} catch {
			// In-memory settings still apply for this session.
		}
		prompt = null;
		exit(true);
	}

	function previewExpired() {
		// A background tab can receive input before its next animation frame.
		return prompt === "keep" && performance.now() >= deadline;
	}

	function onKeyDown(stage, key, repeat) {
		if (prompt) {
			if (previewExpired()) return finish(false);
			if (repeat) return;
			if (key === Keys.KEY_N) return finish(false);
			if (key !== Keys.KEY_Y) return;
			if (prompt === "keep") return finish(true);
			resize(draft.Resolution);
			prompt = "keep";
			deadline = performance.now() + 10000;
		} else if (key === Keys.ESCAPE) {
			return exit(false);
		} else if (key === Keys.ENTER) {
			if (draft.Resolution === saved.Resolution) return finish(true);
			prompt = "resize";
		} else if (key === Keys.UP_ARROW || key === Keys.DOWN_ARROW) {
			const step = key === Keys.UP_ARROW ? -1 : 1;
			const count = optionRows.length;
			selected = (selected + step + count) % count;
			if (selected === 1 && draft.StartOrder >= 3) selected += step;
		} else if (key === Keys.LEFT_ARROW || key === Keys.RIGHT_ARROW) {
			const [, name, values] = optionRows[selected];
			const step = key === Keys.LEFT_ARROW ? -1 : 1;
			draft[name] = values[(values.indexOf(draft[name]) + step + values.length) % values.length];
			syncFirstRound();
		} else return;
		draw();
	}

	function onTick() {
		if (previewExpired()) finish(false);
	}
}

function createOptionsGraphics(assets) {
	const container = new createjs.Container();
	const c = GameColors;
	return { container, draw };

	function draw(rows, selected, prompt) {
		container.removeAllChildren();
		const cx = SCREEN_WIDTH_CENTER, cy = SCREEN_HEIGHT_CENTER;
		const x = cx - 180, y = cy - 177;
		if (prompt === "keep") {
			dialog(cx, cy, ["Your screen has now been resized.", "Do you want to keep this setting (y/n)?"]);
			return;
		}
		showPCX(assets, container, "frame.pcx", cx - 318, cy - 235, 636, 235);
		showPCX(assets, container, "frame.pcx", cx - 318, cy, 636, 235);
		drawBox(assets, container, c, x, y, x + 360, y + 352);
		drawFrame(container, c, x + 8, y + 18, x + 352, y + 344);
		outTextXY(container, c.DARKGRAY, "O P T I O N S", cx, y + 6, "center");
		drawBox(assets, container, c, x, y + 357, x + 360, y + 373, true);
		outTextXY(container, c.DARKGRAY, "Press Enter to apply settings, ESC to cancel", cx, y + 361, "center");

		const headings = { 0: "Gameplay", 8: "Land generator", 10: "Audio/Video" };
		let top = y + 24;
		rows.forEach(({ label, text, disabled }, i) => {
			if (headings[i]) {
				container.addChild(barAsShape(c.DARKBLUE, x + 12, top, x + 348, top + 12));
				outTextXY(container, c.WHITE, headings[i], cx, top + 2, "center", c.BLACK);
				top += 20;
			}
			if (selected === i) container.addChild(barAsShape(c.DARKESTGREEN, x + 12, top, x + 348, top + 12));
			const color = disabled ? c.GRAY : c.WHITE;
			outTextXY(container, color, label, x + 30, top + 2, "left", c.BLACK);
			outTextXY(container, color, text, x + 260, top + 2, "center", c.BLACK);
			const arrows = new createjs.Shape();
			for (const side of [-1, 1]) {
				for (const d of [2, 0]) {
					arrows.graphics.beginFill(d ? c.BLACK : color);
					for (let n = 0; n < 4; n++) {
						arrows.graphics.drawRect(x + 260 + side * (67 - n) + d, top + 6 - n + d, 1, n * 2 + 1);
					}
					arrows.graphics.endFill();
				}
			}
			container.addChild(arrows);
			top += 20;
		});
		if (prompt === "resize") dialog(cx, cy, [
			"Your screen will now be resized.",
			"If the screen acts wierd, then wait 10 sec.",
			"and the original mode will be restored.",
			"Do you wish to apply the new mode (y/n)?"
		]);
	}

	function dialog(cx, cy, lines) {
		const half = 9 + lines.length * 5;
		drawBox(assets, container, c, cx - 180, cy - half, cx + 180, cy + half);
		lines.forEach((text, i) => outTextXY(container, c.WHITE, text, cx,
			cy - half + 6 + i * 10 + (i === lines.length - 1 ? 4 : 0), "center", c.BLACK));
	}
}
