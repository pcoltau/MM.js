"use strict";

// ENDSTATS.PAS MakeList compares the unrounded totals in final start order.
function endAwards(players) {
	function award(title, metric, unit) {
		let score = -1000;
		const winners = [];
		for (const player of players) {
			const value = metric(player.overallStats);
			if (value > score) {
				score = value;
				winners.length = 0;
			}
			if (value === score) winners.push(player);
		}
		const total = endRound(score);
		const caption = unit ? `With a total of ${total} ${unit}:` : `With a hit percentage of ${total}%:`;
		return { title, winners, caption, height: 44 + winners.length * 10 };
	}
	return [
		award("The Winner", s => s.points, "points"),
		award("The Mayhem Award", s => s.damage, "damage"),
		award("The Assassin Award", s => s.kills, "frags"),
		award("The Sniper Award", s => s.shots ? (s.shots - s.misses) / s.shots * 100 : 0)
	];
}

// Pascal Round uses the even neighbour on exact halves.
function endRound(value) {
	const n = Math.floor(value);
	return value - n === 0.5 && n % 2 === 0 ? n : Math.round(value);
}

function endBoxes(awards, cx, cy) {
	const upper = cy - 5 - awards[1].height;
	const lower = cy + 5;
	const tops = [upper - 10 - awards[0].height, upper, lower, lower + awards[2].height + 10];
	const boxes = awards.map(({ height }, i) => ({
		left: cx - 150, right: cx + 150, top: tops[i], bottom: tops[i] + height
	}));
	boxes.push({ left: cx - 205, right: cx + 205, top: 6, bottom: 24 });
	return boxes;
}

function endPalette() {
	const colors = [GameColors.BLACK];
	for (const mask of [4, 2, 1, 6, 7, 5, 3]) {
		for (let j = 10; j > 0; j--) {
			const intensity = Math.round(endRound(j * 6.3) * 255 / 63);
			const rgb = [4, 2, 1].map(bit => mask & bit ? intensity : 0);
			colors.push("rgb(" + rgb.join(",") + ")");
		}
	}
	// The outer pixels of the last cyan shade can reach palette slot 71.
	colors.push(GameColors.BLUE);
	return colors;
}

function createFireworks(maxX, maxY, boxes, pixel, random = Math.random) {
	const rand = n => Math.floor(random() * n);
	const angle = () => (rand(90) + 45) * Math.PI / 180;
	const speed = 10 * (maxY / 2000 + 0.2);
	const color = () => rand(7) * 10 + 1;
	function launch() {
		const x = rand(Math.floor(maxX / 10)) + endRound(maxX * 9 / 20);
		const vx = Math.cos(angle()) * speed;
		const vy = -Math.sin(angle()) * speed;
		const common = color();
		const type = rand(4);
		const sparks = Array.from({ length: 8 }, () => {
			const base = type === 3 ? color() : common;
			return { x, y: maxY, vx, vy, base, shade: base, brightness: 10 };
		});
		return { type, sparks, exploded: false };
	}

	function move(rocket) {
		const burst = !rocket.exploded && endRound(rocket.sparks[0].vy) === 0;
		let inside = false;
		for (const s of rocket.sparks) {
			if (s.brightness < 1) continue;
			if (burst) {
				s.vx = Math.cos(rand(360) * Math.PI / 180) * 1.5;
				s.vy = Math.sin(rand(360) * Math.PI / 180) * 1.5;
			} else if (rocket.exploded) {
				s.brightness -= 0.025 + rand(250) / 1000;
				if (s.brightness < 1) continue;
				s.shade = s.base + 10 - endRound(s.brightness + 0.5);
			}
			s.x += s.vx / 1.5;
			s.vy += 0.02;
			s.y += s.vy / 1.5;
			if (s.x > 0 && s.x < maxX && s.y > 0 && s.y < maxY) inside = true;
		}
		if (burst) rocket.exploded = true;
		return inside;
	}

	function draw(rocket, erase) {
		for (const s of rocket.sparks) {
			if (s.brightness < 1 || boxes.some(b => s.x > b.left - 3 && s.x < b.right + 3 &&
				s.y > b.top - 3 && s.y < b.bottom + 3)) continue;
			const x = endRound(s.x), y = endRound(s.y);
			const lit = !erase && rocket.exploded;
			const fade = endRound(s.brightness + 0.5);
			const side = lit ? endRound(s.base + 10 - fade / 2) : 0;
			const corner = lit ? endRound(s.base + 10 - fade / 3) : 0;
			pixel(x, y, erase ? 0 : lit ? s.shade : 41);
			for (const d of [-1, 1]) {
				pixel(x + d, y, side);
				pixel(x, y + d, side);
				if (erase || rocket.type > 0) {
					pixel(x + d, y + 1, corner);
					pixel(x + d, y - 1, corner);
				}
				if (erase || rocket.type > 1) {
					pixel(x + 2 * d, y, side);
					pixel(x, y + 2 * d, side);
				}
			}
			if (!rocket.exploded) break; // All eight launch positions coincide.
		}
	}

	const rockets = Array.from({ length: 15 }, launch);
	let elapsed = 0;
	return function advance(ms) {
		elapsed += ms;
		while (elapsed >= 5) {
			elapsed -= 5;
			for (let i = 0; i < rockets.length; i++) {
				draw(rockets[i], true);
				if (!move(rockets[i])) rockets[i] = launch();
				draw(rockets[i], false);
			}
		}
	};
}

// A resumed tab may deliver minutes of elapsed time. Only animate the
// most recent 100 ms so the next key can dismiss the screen promptly.
function fireworkFrameMs(ms) {
	return Math.min(ms, 100);
}

function createEndStatsScreen(assets) {
	const container = new createjs.Container();
	const c = GameColors;
	let advance;
	container.visible = false;
	return { container, show, hide, tick: ms => advance(fireworkFrameMs(ms)) };

	function hide() {
		container.visible = false;
		container.removeAllChildren();
		advance = null;
	}

	function show(players) {
		const awards = endAwards(players);
		const cx = SCREEN_WIDTH_CENTER;
		const boxes = endBoxes(awards, cx, SCREEN_HEIGHT_CENTER);
		const canvas = document.createElement("canvas");
		canvas.width = SCREEN_WIDTH;
		canvas.height = SCREEN_HEIGHT;
		const ctx = canvas.getContext("2d", { alpha: false });
		const colors = endPalette();
		advance = createFireworks(GET_MAX_X, GET_MAX_Y, boxes, (x, y, index) => {
			ctx.fillStyle = colors[index];
			ctx.fillRect(x, y, 1, 1);
		});
		container.addChild(new createjs.Bitmap(canvas));
		const header = boxes[4];
		drawBox(assets, container, c, header.left, header.top, header.right, header.bottom);
		outTextXY(container, c.DARKGRAY, "T H E   W I N N E R   A N D   T H E   A W A R D S", cx, 12, "center");
		awards.forEach(({ title, caption, winners }, i) => {
			const { left, top, right, bottom } = boxes[i];
			drawBox(assets, container, c, left, top, right, bottom);
			drawFrame(container, c, left + 8, top + 18, right - 8, bottom - 8);
			outTextXY(container, c.DARKGRAY, title, cx, top + 6, "center");
			outTextXY(container, c.WHITE, caption, left + 10, top + 22);
			winners.forEach((p, j) => outTextXY(container, p.color, p.name, left + 12, top + 34 + j * 10));
		});
		container.visible = true;
	}
}
