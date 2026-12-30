"use strict";

let shotAudio;

function playShotSound(hz, durationMs) {
	if (!shotAudio || shotAudio.state !== "running") return;
	// Serialize the short PC speaker clicks when several dots bounce in one frame.
	let start = Math.max(shotAudio.currentTime, playShotSound.nextTime || 0);
	let stop = start + durationMs / 1000;
	let oscillator = shotAudio.createOscillator();
	let volume = shotAudio.createGain();
	oscillator.type = "square";
	oscillator.frequency.value = hz;
	volume.gain.value = 0.05;
	oscillator.connect(volume);
	volume.connect(shotAudio.destination);
	oscillator.start(start);
	oscillator.stop(stop);
	playShotSound.nextTime = stop;
}

function createGame(catalogue, onExit, assets, context, config) {
	const { wepList } = catalogue;
	let soundOn = getConfigBool(config, "SoundOn", true);
	let noWind = getConfigBool(config, "NoWind", false);
	let shouldShufflePlayers = getConfigBool(config, "FStartOrder", true); // FRoundRandom in MM
	let startOrder = getConfigInt(config, "StartOrder", 1);
	let economyFactor = getConfigInt(config, "Economy", 3);
	let landSmooth = getConfigInt(config, "LandSmooth", 12);
	let landComplex = getConfigInt(config, "LandComplex", 35);
	let fastShot = getConfigBool(config, "FastShot", false);
	let tracers = getConfigBool(config, "Tracers", true);
	let traceColorAsTank = getConfigBool(config, "TraceColAsTank", true);
	let commentDelayMs = getConfigInt(config, "CommentDelay", 2000);
	let pButDisabled = getConfigBool(config, "PBut", false);

	let States = {
		SHOW_ROUND_NUMBER: 0,
		PLAYER_READY: 1, // arrow blinking, waiting for input
		ADJUSTING_CANNON: 2,
		SELECTING_WEAPON: 3,
		CANNON_FIRED: 4,
		ENDING_SHOT: 5,
		SHOW_ROUND_STATS: 6
	} 
	let currentState = States.SHOW_ROUND_NUMBER;

	let wind = 0;
	let currentPlayerIndex = 0;
	let pList = []; // playerList - it's called PList in MM
	let currentRound = 1;
	let livePlayers = 0;

	let blinkingArrowSpeed = 0.2; // approximate value - the value in MM (0.1) seems too fast, and is semi CPU dependent
	let blinkingArrowCounter = 0;
	let blinkingArrowVisible = false;

	let firedCannon = null; // the returned object from the fireCannon() function.
	let endingShot = null; // the returned object from the endShot() function.
	let landTop = null;
	let selectedWeaponIndex = 0; // used in SELECTING_WEAPON state - index into player.weaponList
	let selectedWeaponTopIndex = 0; // used in SELECTING_WEAPON state - index into player.weaponList
	let selectedWeaponBottomIndex = 0; // used in SELECTING_WEAPON state - index into player.weaponList
	let gameSettings = { numRounds: 15, winCon: 0 };

	let gameGraphics = createGameGraphics(assets, wepList, context, {
		landSmooth: landSmooth,
		landComplex: landComplex
	});
	let roundStatsScreen = createRoundStatsScreen(gameGraphics);

	return {
		container: gameGraphics.container,
        onKeyDown: onKeyDown,
		onTick: onTick,
		onShow: onShow,
		initGame: initGame
	}

	function onShow() {
		livePlayers = pList.length;
		currentPlayerIndex = 0;
		roundStatsScreen.hide();
		gameGraphics.clearGameImage();
		landTop = gameGraphics.generateLand();
		gameGraphics.drawLand(landTop);
		wind = noWind ? 0 : Math.floor(Math.random() * 41) - 20;
		gameGraphics.updateWind(wind);

		if (shouldShufflePlayers && currentRound === 1) {
			shufflePlayers(pList);
		}
		let currentPlayer = pList[currentPlayerIndex];
		gameGraphics.updateOverviewAfterCurrentPlayerChange(currentPlayer);
		setRandomPlayerPositions(pList, landTop);
		showAllTanks();
		gameGraphics.showRoundSign(currentRound)
	}

    function onKeyDown(stage, key) {
		let currentPlayer = pList[currentPlayerIndex];
		switch (currentState) {
			case States.SHOW_ROUND_NUMBER:
				gameGraphics.hideRoundSign();
				currentState = States.PLAYER_READY;
				break;
			case States.PLAYER_READY:
				blinkingArrowCounter = 0;
				setCurrentTankArrowVisibility(true);
				currentState = States.ADJUSTING_CANNON;
				// no break - we want to handle the key
			case States.ADJUSTING_CANNON: {
				handleAdjustingCannon(currentPlayer, key);
				break;
			}
			case States.SELECTING_WEAPON: {
				handleSelectingWeapon(currentPlayer, key);
				break;
			}
			case States.SHOW_ROUND_STATS: {
				roundStatsScreen.onKeyDown(stage, key);
				break;
			}
		}
	}

	function handleAdjustingCannon(currentPlayer, key) {
		switch (key) {
			case Keys.LEFT_ARROW: 
			case Keys.NUMPAD_4:
				currentPlayer.angle += (gameEngine.isKeyDown[Keys.SHIFT] || key === Keys.NUMPAD_4) ? Math.PI/180 : Math.PI/45;
				if (currentPlayer.angle > Math.PI) {
					currentPlayer.angle = 0;
				}
				gameGraphics.updateCannonAngleAndText(currentPlayer);
				break;
			case Keys.RIGHT_ARROW:
			case Keys.NUMPAD_6:
				currentPlayer.angle -= (gameEngine.isKeyDown[Keys.SHIFT] || key === Keys.NUMPAD_6) ? Math.PI/180 : Math.PI/45;
				if (currentPlayer.angle < 0) {
					currentPlayer.angle = Math.PI;
				}
				gameGraphics.updateCannonAngleAndText(currentPlayer);
				break;
			case Keys.UP_ARROW:
			case Keys.NUMPAD_8:
				currentPlayer.power += (gameEngine.isKeyDown[Keys.SHIFT] || key === Keys.NUMPAD_8) ? 1 : 25;
				if (currentPlayer.power > currentPlayer.maxPower) {
					currentPlayer.power = currentPlayer.maxPower;
				}
				gameGraphics.updatePowerText(currentPlayer);
				break;
			case Keys.DOWN_ARROW:
			case Keys.NUMPAD_2:
				currentPlayer.power -= (gameEngine.isKeyDown[Keys.SHIFT] || key === Keys.NUMPAD_2) ? 1 : 25;
				if (currentPlayer.power < 0) {
					currentPlayer.power = 0;
				}
				gameGraphics.updatePowerText(currentPlayer);
				break;
			case Keys.HOME:
				currentPlayer.power = currentPlayer.maxPower;
				gameGraphics.updatePowerText(currentPlayer);
				break;
			case Keys.END:
				currentPlayer.power = 0;
				gameGraphics.updatePowerText(currentPlayer);
				break;
			case Keys.TAB:
				currentState = States.SELECTING_WEAPON;
				showWeaponsList(currentPlayer, wepList);
				break;
			case Keys.KEY_P:
				if (!pButDisabled) {
					switchToNextPlayer();
				}
				break;
			case Keys.PAGE_UP:
				currentPlayer.currentWep--;
				if (currentPlayer.currentWep < 0) {
					currentPlayer.currentWep = currentPlayer.weaponList.length - 1;
				}
				gameGraphics.updateWeaponNameAndAmmoText(currentPlayer);
				break;
			case Keys.PAGE_DOWN:
				currentPlayer.currentWep++;
				if (currentPlayer.currentWep === currentPlayer.weaponList.length) {
					currentPlayer.currentWep = 0;
				}
				gameGraphics.updateWeaponNameAndAmmoText(currentPlayer);
				break;
			case Keys.SPACE:
				if (soundOn && window.AudioContext) {
					if (!shotAudio) shotAudio = new AudioContext();
					if (shotAudio.state === "suspended") shotAudio.resume();
				}
				setCurrentTankArrowVisibility(false);
				currentState = States.CANNON_FIRED;
				let currentWeapon = wepList[currentPlayer.weaponList[currentPlayer.currentWep].weaponIndex];
				firedCannon = fireCannon(currentWeapon, pList, currentPlayerIndex, wind, landTop, gameGraphics, fireCannonDone, {
					fastShot: fastShot,
					tracers: tracers,
					traceColorAsTank: traceColorAsTank
				});
				break;
		}		
	}

	function handleSelectingWeapon(currentPlayer, key)
	{
		// TAB, Space and enter selects the weapon. ESC cancels
		let itemCount = Math.min(currentPlayer.weaponList.length, 5);
		switch (key) {
			case Keys.UP_ARROW:
			case Keys.NUMPAD_8:
				moveWeaponSelection(currentPlayer, -1);
				break;
			case Keys.DOWN_ARROW:
			case Keys.NUMPAD_2:
				moveWeaponSelection(currentPlayer, 1);
				break;
			case Keys.HOME:
				moveWeaponSelection(currentPlayer, -Number.MAX_VALUE);
				break;
			case Keys.END:
				moveWeaponSelection(currentPlayer, Number.MAX_VALUE);
				break;
			case Keys.PAGE_UP:
				moveWeaponSelection(currentPlayer, -itemCount);
				break;
			case Keys.PAGE_DOWN:
				moveWeaponSelection(currentPlayer, itemCount);
				break;
			case Keys.TAB:
			case Keys.SPACE:
			case Keys.ENTER:
				currentPlayer.currentWep = selectedWeaponIndex;
				gameGraphics.updateWeaponNameAndAmmoText(currentPlayer);
				// no break, fallthrough
			case Keys.ESCAPE:
				gameGraphics.hideWeaponsContainer();
				currentState = States.ADJUSTING_CANNON;
				break;
		}		
	}

	function switchToNextPlayer() {
		setCurrentTankArrowVisibility(false);
		do {
			currentPlayerIndex++;
			if (currentPlayerIndex === pList.length) {
				currentPlayerIndex = 0;
			}
		} while (pList[currentPlayerIndex].maxPower <= 0)
		let currentPlayer = pList[currentPlayerIndex];
		gameGraphics.updateOverviewAfterCurrentPlayerChange(currentPlayer);

		if (!noWind) {
			wind += Math.floor(Math.random() * 11) - 5;
			if (wind < -20) {
				wind -= (wind + 20) * 2;
			}
			if (wind > 20) {
				wind -= (wind - 20) * 2;
			}
			gameGraphics.updateWind(wind);
		}

		currentState = States.PLAYER_READY;
	}

	function onTick(stage, deltaInSeconds) {
		switch (currentState) {
			case States.PLAYER_READY:
			    handleBlinkingArrow(deltaInSeconds);
				break;
			case States.CANNON_FIRED:
				firedCannon.onTick(stage, deltaInSeconds);
				break;
			case States.ENDING_SHOT:
				endingShot.onTick(stage, deltaInSeconds);
				break;
			case States.SHOW_ROUND_STATS:
				roundStatsScreen.onTick(stage, deltaInSeconds);
				break;
		}
	}

	function handleBlinkingArrow(deltaInSeconds) {
		blinkingArrowCounter += deltaInSeconds;
		if (blinkingArrowVisible) {
			if (blinkingArrowCounter >= blinkingArrowSpeed) {
				blinkingArrowCounter = 0;
				setCurrentTankArrowVisibility(false);
			}
		}
		else {
			if (blinkingArrowCounter >= blinkingArrowSpeed / 2) {
				blinkingArrowCounter = 0;
				setCurrentTankArrowVisibility(true);
			}
		}
	}

	function setCurrentTankArrowVisibility(visible) {
		blinkingArrowVisible = visible;
		gameGraphics.setTankArrowVisibility(pList[currentPlayerIndex].color, blinkingArrowVisible);
	}

	function initGame(playerNames, settings) {
		setSettings(settings);
		currentRound = 1;
		pList = [];
		for (let i = 0; i < playerNames.length; ++i) {
			let player = createNewPlayer(playerNames[i], i);
			pList.push(player);
		}
	}

	function createNewPlayer(playerName, playerIndex) {
		let color = playerColorTable[playerIndex];
		let secColor = playerColorTable[playerIndex + 8];
		let player = {
			name: playerName,
			power: 0,
			maxPower: 0,
			armour: 0,
			armourment: ArmourTypes.NoArmour,
			parachutes: 0,
			shield: false,
			angle: 0,
			posX: 0,
			posY: 0,
			color: color,
			secColor: secColor,
			rgbSecColor: Palette.getRGBFromColor(secColor),
			weaponList: [
				{ammo: -1, weaponIndex: 0},
				{ammo: 5, weaponIndex: 1},
				{ammo: 5, weaponIndex: 3}, // 3-38 are for test!
				{ammo: 5, weaponIndex: 4},
				{ammo: 5, weaponIndex: 5},
				{ammo: 5, weaponIndex: 6},
				{ammo: 5, weaponIndex: 7},
				{ammo: 5, weaponIndex: 8},
				{ammo: 5, weaponIndex: 9},
				{ammo: 5, weaponIndex: 10},
				{ammo: 5, weaponIndex: 11},
				{ammo: 5, weaponIndex: 12},
				{ammo: 5, weaponIndex: 13},
				{ammo: 5, weaponIndex: 14},
				{ammo: 5, weaponIndex: 15},
				{ammo: 5, weaponIndex: 16},
				{ammo: 5, weaponIndex: 17},
				{ammo: 5, weaponIndex: 18},
				{ammo: 5, weaponIndex: 19},
				{ammo: 5, weaponIndex: 20},
				{ammo: 5, weaponIndex: 21},
				{ammo: 5, weaponIndex: 22},
				{ammo: 5, weaponIndex: 23},
				{ammo: 5, weaponIndex: 24},
				{ammo: 5, weaponIndex: 25},
				{ammo: 5, weaponIndex: 26},
				{ammo: 5, weaponIndex: 27},
				{ammo: 5, weaponIndex: 28},
				{ammo: 5, weaponIndex: 29},
				{ammo: 5, weaponIndex: 30},
				{ammo: 5, weaponIndex: 31},
				{ammo: 5, weaponIndex: 32},
				{ammo: 5, weaponIndex: 33},
				{ammo: 5, weaponIndex: 34},
				{ammo: 5, weaponIndex: 35},
				{ammo: 5, weaponIndex: 36},
				{ammo: 5, weaponIndex: 37},
				{ammo: 5, weaponIndex: 38},
				{ammo: 1, weaponIndex: 2}],
			currentWep: 0,
			roundStats: { // .Stats[1] in MM
				shots: 0,
				headshots: 0,
				misses: 0,
				damage: 0,
				kills: 0,
				profit: 0,
				points: 0,
				place: 1
			},
			overallStats: { // .Stats[2] in MM
				shots: 0,
				headshots: 0,
				misses: 0,
				damage: 0,
				kills: 0,
				profit: 0,
				points: 0,
				place: 1
			}
		};
		initializePlayerForRound(player);
		return player;
	}

	function setRandomPlayerPositions(players, landTop) {
		let averagePlayerSpace = Math.floor(GET_MAX_X / (players.length * 2));
		let n = 0;
		let ok = false
		do {
			for (let i = 0; i < players.length; ++i) {
				n = 0;
				do {
					ok = true;
					players[i].posX = Math.floor(Math.random() * (GET_MAX_X - 20)) + 10;
					for (let x = 0; x < i; ++x) {
						if (players[i].posX < players[x].posX + averagePlayerSpace && players[i].posX > players[x].posX - averagePlayerSpace) {
							ok = false;
						}
					} 
					n++;
				} while (!ok && n < 100);
			}
		} while (!ok || n === 100);

		for (let i = 0; i < players.length; ++i) {
			let posY = landTop[players[i].posX];
			posY = (posY === GET_MAX_Y - 18) ? posY - 2 : posY - 1;
			players[i].posY = posY;

			gameGraphics.updateTankPosition(players[i].color, players[i].posX, players[i].posY);
		}
	}

	function shufflePlayers(players) {
		for (let i = 0; i < players.length; ++i)	{
			let m = Math.floor(Math.random() * players.length);
			let n;
			do {
				n = Math.floor(Math.random() * players.length);
			} while (n === m);
			let playerMem = players[m];
			players[m] = players[n];
			players[n] = playerMem;
		}
	}

	function shuffleIndices(list) {
		for (let i = 0; i < list.length; ++i) {
			let m = Math.floor(Math.random() * list.length);
			let n;
			do {
				n = Math.floor(Math.random() * list.length);
			} while (n === m);
			let mem = list[m];
			list[m] = list[n];
			list[n] = mem;
		}
	}

	function showAllTanks() {
		for (let i = 0; i < pList.length; ++i) {
			gameGraphics.setCannonAngle(pList[i]);
			if (pList[i].shield) {
				gameGraphics.setTankShieldVisibility(pList[i].color, true);
			}
			gameGraphics.setTankVisibility(pList[i].color, true);
		}		
	}

	function fireCannonDone(hole, shots, weapon) {
		firedCannon = null;
		gameGraphics.moveDirt(landTop, hole);
		currentState = States.ENDING_SHOT;
		endingShot = endShot(gameGraphics, landTop, currentPlayerIndex, pList, livePlayers, shots, wind, wepList, endingShotDone, {
			commentDelayMs: commentDelayMs,
			playSound: soundOn ? playShotSound : null
		});
	}

	function endingShotDone(playersLeft) {
		livePlayers = playersLeft;
		endingShot = null;
		if (livePlayers < 2) {
			showRoundStats();
		}
		else {
			switchToNextPlayer();
		}
	}

	function showRoundStats() {
		currentState = States.SHOW_ROUND_STATS;
		roundStatsScreen.show(pList, currentRound, gameSettings.winCon, economyFactor, onRoundStatsDone);
	}

	function onRoundStatsDone() {
		roundStatsScreen.hide();
		applyStartOrder();
		if (currentRound >= gameSettings.numRounds) {
			onExit();
			return;
		}
		currentRound++;
		resetPlayersForNewRound();
		currentState = States.SHOW_ROUND_NUMBER;
		onShow();
	}

	function applyStartOrder() {
		let roundOrder = roundStatsScreen.getRoundOrder();
		if (!roundOrder || roundOrder.length === 0) {
			return;
		}
		let order = roundOrder.slice();
		if (startOrder === 1) {
			order.reverse();
		}
		else if (startOrder === 3) {
			shuffleIndices(order);
		}
		let newList = [];
		for (let i = 0; i < order.length; ++i) {
			newList.push(pList[order[i]]);
		}
		pList = newList;
	}

	function resetPlayersForNewRound() {
		for (let i = 0; i < pList.length; ++i) {
			let player = pList[i];
			initializePlayerForRound(player);
		}
	}

	function setSettings(settings) {
		if (!settings) {
			return;
		}
		gameSettings.numRounds = settings.numRounds;
		gameSettings.winCon = settings.winCon;
	}

	function initializePlayerForRound(player) {
		player.power = 500;
		player.maxPower = 1000;
		player.armour = 0;
		player.armourment = ArmourTypes.NoArmour;
		player.parachutes = 8;
		player.shield = false;
		player.angle = Math.PI / 4;
		player.roundStats = {
			shots: 0,
			headshots: 0,
			misses: 0,
			damage: 0,
			kills: 0,
			profit: 0,
			points: 0,
			place: 1
		};
	}

	function showWeaponsList(player, wepList) {
		selectedWeaponIndex = player.currentWep;
		gameGraphics.showWeaponsContainer(player, wepList);

		let itemCount = Math.min(player.weaponList.length, 5);

		// determine top and bottom index of weapons list
		let maxWeaponIndex = player.weaponList.length - 1;
		let diff = Math.min(2, Math.round(itemCount / 2.0));
		selectedWeaponTopIndex = selectedWeaponIndex - diff;
		selectedWeaponBottomIndex = selectedWeaponIndex + diff;
		if (selectedWeaponTopIndex < 0)
		{
			selectedWeaponTopIndex = 0;
			selectedWeaponBottomIndex = itemCount - 1;
		}
		if (selectedWeaponBottomIndex > maxWeaponIndex)
		{
			selectedWeaponTopIndex = maxWeaponIndex - itemCount + 1;
			selectedWeaponBottomIndex = maxWeaponIndex;
		}
		gameGraphics.updateWeaponsContainer(player, wepList, selectedWeaponTopIndex, selectedWeaponBottomIndex, selectedWeaponIndex);
	}

	function moveWeaponSelection(player, delta) {
		let itemCount = Math.min(player.weaponList.length, 5);
		let maxWeaponIndex = player.weaponList.length - 1;

		selectedWeaponIndex = Math.max(0, Math.min(maxWeaponIndex, selectedWeaponIndex + delta));
		if (selectedWeaponIndex < selectedWeaponTopIndex)
		{
			selectedWeaponTopIndex = selectedWeaponIndex;
			selectedWeaponBottomIndex = selectedWeaponIndex + itemCount - 1;
		}
		if (selectedWeaponIndex > selectedWeaponBottomIndex)
		{
			selectedWeaponBottomIndex = selectedWeaponIndex;
			selectedWeaponTopIndex = selectedWeaponIndex - itemCount + 1;
		}
		gameGraphics.updateWeaponsContainer(player, wepList, selectedWeaponTopIndex, selectedWeaponBottomIndex, selectedWeaponIndex);
	}
}
