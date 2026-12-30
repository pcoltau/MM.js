"use strict";

function fireCannon(weapon, players, currentPlayerIndex, wind, landTop, gameGraphics, fireCannonDone, options) {
	let fastShot = options && options.fastShot !== undefined ? options.fastShot : false;
	let tracers = options && options.tracers !== undefined ? options.tracers : true;
	let traceColorAsTank = options && options.traceColorAsTank !== undefined ? options.traceColorAsTank : true;

	const playSound = options?.playSound;
	let waitMs = 0;
	let nextStep = fly;
	const keys = [];

	let rgbSky = Palette.getRGBFromColor(GameColors.SKY);
	let rgbDarkGray = Palette.getRGBFromColor(GameColors.DARKGRAY);
	let rgbYellow = Palette.getRGBFromColor(GameColors.YELLOW);

	let currentPlayer = players[currentPlayerIndex];

	let divided = (weapon.class === "multishot" || weapon.class === "guiding");
	let shotCount = (weapon.class === "multishot") ? weapon.shots : 1;
	let leapCount = (weapon.class === "leap") ? weapon.leaps : 1;
	// Forty units per bar pixel so 0.025 passive and 0.5 steering costs are exact.
	let fuel = weapon.class === "guiding" ? 50 * 40 : 0;
	let volleyEnd = shotCount;
	let glevel = (weapon.class === "guiding") ? weapon.shots : 0;
	let exNum = 0;
	let maxYReached = false;
	let currentLeap = 0;
	let currentShot = 0;
	let shots = [];
	let hole = Array(SCREEN_WIDTH).fill(false); // used to indicate which x coordinates to update when "moving dirt"

	if (weapon.class === "guiding") {
		gameGraphics.showGuidance();
		gameGraphics.updateGuidance(50);
	}

	let lv = currentPlayer.power / 650;
	let ay = 0.001;
	let ax = (wind / 100000);

	for (let i = 0; i < shotCount; ++i) {
		shots[i] = [];
		let shot = createNewShot();
		shot.px = Math.round(Math.cos(currentPlayer.angle) * 6) + currentPlayer.posX;
		shot.py = -Math.round(Math.sin(currentPlayer.angle) * 6) + currentPlayer.posY - 3;
		shot.vx = Math.cos(currentPlayer.angle) * (lv - i / 25);
		shot.vy = -Math.sin(currentPlayer.angle) * (lv - i / 25);
		if (playSound) {
			playSound(200, 5);
			waitMs += 5;
		}

		shots[i][0] = shot; // [shotNum, leapNum]
	}

	if (weapon.class === "nitro") {
		if (weapon.dam * lv > 25) {
			shotCount = 1;
			exNum = 1;
			shots[0][0].dead = true;
			nextStep = impact;
		}
	}

	return {
		onTick, onKeyDown
	};

	function createNewShot() {
		return {
			px: 0,
			py: 0,
			vx: 0.0,
			vy: 0.0,
			exp: 0,
			rollingDir: 0,
			dead: false,
			miss: true
		};
	}

	function onKeyDown(key) {
		if (fuel > 0 && nextStep === fly) {
			// ReadKeys consumes one key per MoveShot, including non-steering keys.
			keys.push(key);
		}
	}

	function onTick(stage, deltaInSeconds) {
		if (!nextStep) return;
		// Pascal blocks after each operation. Carry unused time across state changes.
		waitMs -= deltaInSeconds * 1000;
		while (nextStep && waitMs <= 0) nextStep();
		gameGraphics.updateGameImage();
	}

	function fly() {
		const shot = shots[currentShot][currentLeap];
		moveShot(shot);
		waitMs += fastShot || shotCount - exNum >= 3 ? 1 : 2;
		if (shot.dead) {
			exNum++;
			nextStep = impact;
		} else {
			// The Pascal for-loop's upper bound is fixed before a MIRV splits.
			if (++currentShot >= volleyEnd) {
				currentShot = 0;
				volleyEnd = shotCount;
			}
			selectLiveShot();
		}
	}

	function selectLiveShot() {
		while (shots[currentShot][currentLeap].dead) {
			currentShot = (currentShot + 1) % shotCount;
		}
	}

	function impact() {
		const shot = shots[currentShot][currentLeap];
		if (weapon.class === "roller") {
			const x = Math.round(shot.px);
			gameGraphics.drawShot(x, Math.round(shot.py), rgbSky);
			shot.py = landTop[x] - 1;
			nextStep = roll;
		} else {
			nextStep = explode;
		}
	}

	function roll() {
		if (moveRoller(shots[currentShot][currentLeap])) nextStep = explode;
		waitMs += 10;
	}

	function explode() {
		const shot = shots[currentShot][currentLeap];
		const x = Math.round(shot.px);
		const y = Math.round(shot.py);
		const radius = ++shot.exp;
		hole[x] = true;
		if (x + radius < GET_MAX_X - 1) hole[x + radius] = true;
		if (x - radius > 1) hole[x - radius] = true;
		// ExpCol is one-based. Use its first colour when the scaled radius rounds to zero.
		const index = Math.max(1, Math.round(radius / weapon.dam * ExplosionColors.length));
		gameGraphics.drawExplosionCircle(x, y, radius, ExplosionColors[index - 1]);
		waitMs++;
		if (radius === weapon.dam) nextStep = finishExplosion;
	}

	function finishExplosion() {
		const shot = shots[currentShot][currentLeap];
		const x = Math.round(shot.px);
		const y = Math.round(shot.py);
		gameGraphics.clearExplosionCircle(x, y, weapon.dam);
		if (currentLeap < leapCount - 1) gameGraphics.drawShot(x, y, rgbYellow);
		nextStep = fly;
		if (exNum < shotCount) {
			selectLiveShot();
			return;
		}
		if (++currentLeap === leapCount) {
			nextStep = null;
			if (weapon.class === "guiding") gameGraphics.hideGuidance();
			fireCannonDone(hole, shots, weapon);
			return;
		}
		currentShot = 0;
		volleyEnd = shotCount;
		exNum = 0;
		lv *= 0.85;
		for (const trajectory of shots) {
			const previous = trajectory[currentLeap - 1];
			gameGraphics.drawShot(Math.round(previous.px), Math.round(previous.py), rgbSky);
			const leap = createNewShot();
			leap.px = previous.px;
			leap.py = previous.py;
			leap.vx = Math.cos(Math.floor(Math.random() * 314) / 100) * lv;
			leap.vy = -Math.sin(Math.floor(Math.random() * 314) / 100) * lv;
			trajectory.push(leap);
		}
	}

	function moveRoller(shot) {
		let roundedX = Math.round(shot.px);
		let roundedY = Math.round(shot.py);

		function checkRightOrLeft(left) {
			let i = 0;
			while (landTop[roundedX + i] - 1 === roundedY && Math.abs(i) < 20) {
				i = i + (left ? -1 : 1);
			}
			if (Math.abs(i) === 20) {
				return 0;
			}
			else if (landTop[roundedX + i] - 1 < roundedY) {
				return -1;
			}
			else {
				return 1;
			}
		}

		gameGraphics.drawShot(roundedX, roundedY, rgbSky);
		let yr = checkRightOrLeft(false);
		let yl = checkRightOrLeft(true);
		let dir = 0;
		if (yr > yl) {
			dir = 1;
		}
		if (yr < yl) {
			dir = -1;
		}
		let flatGround = (yr === yl);
		let directionChanged = (shot.rollingDir !== 0 && dir !== shot.rollingDir);
		let outOfScreen = (shot.px + dir > GET_MAX_X - 2 || shot.px + dir < 2);
		if (!flatGround && !directionChanged && !outOfScreen) {
			for (let i = 0; i < players.length; ++i) {
				let player = players[i];
				if (player.maxPower > 0) {
					if (roundedX < player.posX + 4 && roundedX > player.posX - 4 &&
						roundedY < player.posY + 3 && roundedY > player.posY - 2) {
						return true;
					}
				}
			}
			shot.px += dir;
			roundedX = Math.round(shot.px);
			shot.rollingDir = dir;
			shot.py = landTop[roundedX] - 1;
			roundedY = Math.round(shot.py);
			gameGraphics.drawShot(roundedX, roundedY, rgbYellow);
			return false;
		}
		else {
			return true;
		}
	}

	function moveShot(shot) {
		let roundedX = Math.round(shot.px);
		let roundedY = Math.round(shot.py);
		gameGraphics.drawShot(roundedX, roundedY, tracers ? (traceColorAsTank ? currentPlayer.rgbSecColor : rgbDarkGray) : rgbSky);
		handleGuidance(shot);
		shot.vy += ay;
		shot.vx += ax;
		if (shot.px + shot.vx > GET_MAX_X - 2 || shot.px + shot.vx < 2) {
			if (weapon.class !== "nitro") {
				shot.vx *= -0.9;
				bounceSound();
			}
			else {
				shot.dead = true;
			}
		}
		shot.px += shot.vx;
		if (shot.py + shot.vy > GET_MAX_Y - 19) {
			if (weapon.class !== "nitro") {
				shot.vy *= -0.5;
				bounceSound();
			}
			else {
				shot.dead = true;
			}
		}
		if (shot.py + shot.vy < 19) {
			if (weapon.class !== "nitro") {
				shot.vy *= -0.9;
				bounceSound();
			}
			else {
				shot.dead = true;
			}
		}
		shot.py += shot.vy;
		roundedX = Math.round(shot.px);
		roundedY = Math.round(shot.py);
		let hitGround = gameGraphics.isGround(roundedX, roundedY);
		if (hitGround) {
			shotHitGround(shot);
		}
		gameGraphics.drawShot(roundedX, roundedY, rgbYellow);
		if (fuel > 0) {
			fuel--;
			gameGraphics.updateGuidance(Math.round(fuel / 40));
		}
		if (shot.vy > 0) {
			maxYReached = true;
			if (!divided && weapon.shots > 1) {
				divideMirv(shot);
			}
		}
		for (let i = 0; i < players.length; ++i) {
			let player = players[i];
			if (player.maxPower > 0) {
				if (player.shield && !(currentPlayerIndex == i && !maxYReached)) {
					bendShot(shot, player.posX, player.posY);
				}
				if (roundedX < player.posX + 5 && roundedX > player.posX - 5 &&
					roundedY < player.posY + 2 && roundedY > player.posY - 3) {
					shot.dead = true;
				}
			}
		}
		if (Math.abs(shot.vy) < 0.08 && shot.py + shot.vy > GET_MAX_Y - 19) {
			shot.dead = true;
		}
	}

	function handleGuidance(shot) {
		if (!fuel || !keys.length) return;
		const key = keys.shift();
		if (key !== Keys.LEFT_ARROW && key !== Keys.RIGHT_ARROW) return;
		const angle = (key === Keys.LEFT_ARROW ? 0.01 : -0.01) * glevel;
		// ReadKeys uses the newly assigned vx in the second expression.
		shot.vx = Math.cos(angle) * shot.vx + Math.sin(angle) * shot.vy;
		shot.vy = -Math.sin(angle) * shot.vx + Math.cos(angle) * shot.vy;
		fuel = Math.max(0, fuel - 20);
		gameGraphics.updateGuidance(Math.round(fuel / 40));
	}

	function bounceSound() {
		if (playSound) {
			playSound(250, 2);
			waitMs += 2;
		}
	}

	function shotHitGround(shot) {
		hole[Math.round(shot.px)] = true;
		if (!weapon.exponimp) {
			shot.vx *= 0.7;
			shot.vy *= 0.7;
			if (Math.abs(shot.vx) < 0.08 && Math.abs(shot.vy) < 0.08) {
				shot.dead = true;
			}
		}
		else {
			shot.dead = true;
		}
	}

	function divideMirv(shot) {
		shotCount = weapon.shots;
		for (let i = 1; i < shotCount; ++i) {
			shots[i] = [];
			shots[i][currentLeap] = { ...shot, dead: false };
			shots[i][currentLeap].vx *= (i / shotCount);
		}
		divided = true;
	}

	function bendShot(shot, posX, posY) {
		if ((shot.py > posY - 100) && (shot.py < posY) &&
			(shot.px > posX - (posY - shot.py) / 2) && 
			(shot.px < posX + (posY - shot.py) / 2)) {
			shot.vy -= (Math.abs(shot.vy) + Math.abs(shot.vx)) / 500 + 0.001;
		}
	}
}