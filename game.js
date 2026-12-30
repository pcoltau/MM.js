"use strict";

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
		SHOW_ROUND_STATS: 6,
		SHOP: 7,
		SHOW_END_STATS: 8,
		PAUSED: 9,
		MASS_KILL: 10
	} 
	let currentState = States.SHOW_ROUND_NUMBER;

	let wind = 0;
	let currentPlayerIndex = 0;
	let pList = []; // playerList - it's called PList in MM
	let currentRound = 1;
	let livePlayers = 0;

	const arrowHiddenMs = 50, arrowVisibleMs = 100;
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
	const pause = createPauseScreen(createPauseGraphics(assets), pButDisabled,
		() => { currentState = States.ADJUSTING_CANNON; }, startMassKill, onExit);
	gameGraphics.container.addChild(pause.container);
	let massKill;
	const roundStatsScreen = createRoundStatsScreen(gameGraphics);
	const shop = createShopScreen(
		createShopGraphics(assets, catalogue.typeList),
		createShopTransactions(catalogue),
		soundOn ? playGameSound : undefined
	);
	gameGraphics.container.addChild(shop.container);
	const endStats = createEndStatsScreen(assets);
	gameGraphics.container.addChild(endStats.container);

	const fading = getConfigBool(config, "Fading", true);
	let fade = null;
	let curtain;
	if (fading) {
		curtain = barAsShape(GameColors.BLACK, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
		curtain.alpha = 0;
		gameGraphics.container.addChild(curtain);
	}

	return {
		container: gameGraphics.container,
        onKeyDown: onKeyDown,
		onTick: onTick,
		onShow, onVisible,
		initGame: initGame
	}

	function onShow() {
		livePlayers = pList.length;
		currentPlayerIndex = 0;
		roundStatsScreen.hide();
		endStats.hide();
		gameGraphics.clearGameImage();
		setRandomPlayerPositions(pList);
		landTop = gameGraphics.generateLand();
		placeTanksOnLand(pList, landTop);
		gameGraphics.drawLand(landTop);
		if (currentRound === 1) wind = noWind ? 0 : Math.floor(Math.random() * 41) - 20;
		gameGraphics.updateWind(wind);

		if (shouldShufflePlayers && currentRound === 1) {
			shufflePlayers(pList);
		}
		let currentPlayer = pList[currentPlayerIndex];
		gameGraphics.updateOverviewAfterCurrentPlayerChange(currentPlayer);
		showAllTanks();
	}

	function onVisible() {
		gameGraphics.showRoundSign(currentRound);
	}

    function onKeyDown(stage, key) {
		// DOS ReadKey does not queue standalone modifiers or lock keys.
		// The engine still tracks held Shift for fine adjustments.
		if (fade || !key || [Keys.SHIFT, Keys.CTRL, Keys.ALT, Keys.LEFT_META, Keys.RIGHT_META,
			Keys.CAPS_LOCK, Keys.NUM_LOCK, Keys.SCROLL_LOCK].includes(key)) return;
		let currentPlayer = pList[currentPlayerIndex];
		switch (currentState) {
			case States.SHOW_ROUND_NUMBER:
				gameGraphics.hideRoundSign();
				blinkingArrowCounter = 0;
				setCurrentTankArrowVisibility(false);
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
			case States.CANNON_FIRED:
				firedCannon.onKeyDown(key);
				break;
			case States.PAUSED:
				pause.onKeyDown(key);
				break;
			case States.SHOP:
				shop.onKeyDown(stage, key);
				break;
			case States.SHOW_END_STATS:
				onExit();
				break;
			case States.SHOW_ROUND_STATS: {
				roundStatsScreen.onKeyDown(stage, key);
				break;
			}
		}
	}

	function handleAdjustingCannon(currentPlayer, key) {
		switch (key) {
			case Keys.ESCAPE:
				currentState = States.PAUSED;
				pause.show();
				break;
			case Keys.LEFT_ARROW: 
			case Keys.NUMPAD_4:
			case Keys.RIGHT_ARROW:
			case Keys.NUMPAD_6: {
				const left = key === Keys.LEFT_ARROW || key === Keys.NUMPAD_4;
				const fine = gameEngine.isKeyDown[Keys.SHIFT] || key === Keys.NUMPAD_4 || key === Keys.NUMPAD_6;
				const degrees = Math.round(currentPlayer.angle * 180 / Math.PI) + (left ? 1 : -1) * (fine ? 1 : 4);
				currentPlayer.angle = degrees > 180 ? 0 : degrees < 0 ? Math.PI : degrees * Math.PI / 180;
				gameGraphics.updateCannonAngleAndText(currentPlayer);
				break;
			}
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
				if (soundOn) enableGameAudio();
				setCurrentTankArrowVisibility(false);
				currentState = States.CANNON_FIRED;
				let currentWeapon = wepList[currentPlayer.weaponList[currentPlayer.currentWep].weaponIndex];
				firedCannon = fireCannon(currentWeapon, pList, currentPlayerIndex, wind, landTop, gameGraphics, fireCannonDone, {
					playSound: soundOn ? playGameSound : null,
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
		blinkingArrowCounter = 0;
		setCurrentTankArrowVisibility(false);
		do {
			currentPlayerIndex++;
			if (currentPlayerIndex === pList.length) {
				currentPlayerIndex = 0;
				advanceWind();
			}
		} while (pList[currentPlayerIndex].maxPower <= 0);
		gameGraphics.updateOverviewAfterCurrentPlayerChange(pList[currentPlayerIndex]);
		currentState = States.PLAYER_READY;
	}

	function advanceWind() {
		if (noWind) return;
		wind += Math.floor(Math.random() * 11) - 5;
		if (wind < -20) wind = -40 - wind;
		if (wind > 20) wind = 40 - wind;
		gameGraphics.updateWind(wind);
	}

	function onTick(stage, deltaInSeconds) {
		if (fade) {
			advanceFade(deltaInSeconds * 1000);
			return;
		}
		switch (currentState) {
			case States.PLAYER_READY:
			    handleBlinkingArrow(deltaInSeconds);
				break;
			case States.CANNON_FIRED:
				firedCannon.onTick(stage, deltaInSeconds);
				break;
			case States.MASS_KILL:
				if (massKill(deltaInSeconds * 1000)) {
					massKill = null;
					livePlayers = 0;
					gameGraphics.updatePowerText(pList[currentPlayerIndex]);
					showRoundStats();
				}
				break;
			case States.ENDING_SHOT:
				endingShot.onTick(stage, deltaInSeconds);
				break;
			case States.SHOW_END_STATS:
				endStats.tick(deltaInSeconds * 1000);
				break;
			case States.SHOW_ROUND_STATS:
				roundStatsScreen.onTick(stage, deltaInSeconds);
				break;
		}
	}

	function handleBlinkingArrow(deltaInSeconds) {
		blinkingArrowCounter += deltaInSeconds * 1000;
		// DRAWING.PAS BlinkArrow hides for 50 ms, then shows for 100 ms.
		blinkingArrowCounter %= arrowHiddenMs + arrowVisibleMs;
		const visible = blinkingArrowCounter >= arrowHiddenMs;
		if (blinkingArrowVisible !== visible) setCurrentTankArrowVisibility(visible);
	}

	function setCurrentTankArrowVisibility(visible) {
		blinkingArrowVisible = visible;
		gameGraphics.setTankArrowVisibility(pList[currentPlayerIndex].color, blinkingArrowVisible);
	}

	function initGame(playerNames, settings) {
		setSettings(settings);
		currentState = States.SHOW_ROUND_NUMBER;
		shop.hide();
		for (const player of pList) {
			gameGraphics.setTankArrowVisibility(player.color, false);
			gameGraphics.setTankVisibility(player.color, false);
		}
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
				{ammo: 1, weaponIndex: 2}
			],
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

	function setRandomPlayerPositions(players) {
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
	}

	function placeTanksOnLand(players, landTop) {

		for (let i = 0; i < players.length; ++i) {
			let posY = landTop[players[i].posX];
			posY = (currentRound > 1 && posY === GET_MAX_Y - 18) ? posY - 2 : posY - 1;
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

	function showAllTanks() {
		for (let i = 0; i < pList.length; ++i) {
			gameGraphics.setCannonAngle(pList[i]);
			gameGraphics.setTankShieldVisibility(pList[i].color, pList[i].shield);
			gameGraphics.setTankVisibility(pList[i].color, true);
		}		
	}

	function fireCannonDone(hole, shots, weapon) {
		firedCannon = null;
		gameGraphics.moveDirt(landTop, hole);
		currentState = States.ENDING_SHOT;
		endingShot = endShot(gameGraphics, landTop, currentPlayerIndex, pList, livePlayers, shots, wind, wepList, endingShotDone, {
			commentDelayMs: commentDelayMs,
			playSound: soundOn ? playGameSound : null
		});
	}

	function endingShotDone(playersLeft) {
		livePlayers = playersLeft;
		endingShot = null;
		if (livePlayers < 2) {
			// ChangePlayer advances once even on the final shot of the round.
			if (currentPlayerIndex === pList.length - 1) advanceWind();
			showRoundStats();
		}
		else {
			switchToNextPlayer();
		}
	}

	function startMassKill() {
		setCurrentTankArrowVisibility(false);
		currentState = States.MASS_KILL;
		if (soundOn) enableGameAudio();
		massKill = createMassKill(pList, gameGraphics, landTop, wind, soundOn ? playGameSound : () => {});
	}

	function showRoundStats() {
		currentState = States.SHOW_ROUND_STATS;
		roundStatsScreen.show(pList, currentRound, gameSettings.winCon, economyFactor, onRoundStatsDone);
	}

	// IMG_FADE.PAS: FadeOut(1) has 64 three-ms steps and FadeIn(1) has 63 four-ms steps.
	function changeRoundScreen(swap, onVisible) {
		if (!fading) {
			swap();
			onVisible();
			return;
		}
		fade = { elapsed: 0, swap, onVisible };
	}

	function advanceFade(ms) {
		fade.elapsed += ms;
		if (fade.elapsed < FADE_OUT_MS) {
			curtain.alpha = fade.elapsed / FADE_OUT_MS;
			return;
		}
		if (fade.swap) {
			fade.swap();
			fade.swap = null;
		}
		curtain.alpha = Math.max(0, 1 - (fade.elapsed - FADE_OUT_MS) / FADE_IN_MS);
		if (curtain.alpha === 0) {
			const finish = fade.onVisible;
			fade = null;
			finish();
		}
	}

	function onRoundStatsDone() {
		applyStartOrder();
		if (currentRound >= gameSettings.numRounds) {
			changeRoundScreen(() => {
				roundStatsScreen.hide();
				currentState = States.SHOW_END_STATS;
				endStats.show(pList);
			}, () => {});
			return;
		}
		changeRoundScreen(() => {
			roundStatsScreen.hide();
			currentState = States.SHOP;
			shop.showFrame();
		}, () => shop.show(pList, onShopDone));
	}

	function onShopDone() {
		changeRoundScreen(() => {
			shop.hide();
			currentRound++;
			resetPlayersForNewRound();
			currentState = States.SHOW_ROUND_NUMBER;
			onShow();
		}, onVisible);
	}

	function applyStartOrder() {
		// SHOWSTAT.PAS swaps the current list, not the ranking list.
		if (startOrder === 3) {
			shufflePlayers(pList);
		} else if (startOrder === 1 || startOrder === 2) {
			const order = roundStatsScreen.getRoundOrder();
			if (startOrder === 1) order.reverse();
			pList = order.map(index => pList[index]);
		}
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
		player.currentWep = 0;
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
		selectedWeaponTopIndex = Math.max(0, Math.min(selectedWeaponIndex - 2, maxWeaponIndex - itemCount + 1));
		selectedWeaponBottomIndex = selectedWeaponTopIndex + itemCount - 1;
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
