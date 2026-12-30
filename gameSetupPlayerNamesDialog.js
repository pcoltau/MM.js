"use strict";

function createPlayerNamesDialog(assets, onDone) {

	let playerIndex = 0;
	let playerName = "";
	let playerHeadlineText = null;
	let playerNameText = null;
	let playerNamesDialog = createPlayerNamesDialog();

	return {
		container: playerNamesDialog,
		setPlayerIndex: setPlayerIndex,
        onKeyPress: onKeyPress,
        onKeyDown: onKeyDown,
	};

	function createPlayerNamesDialog() {
        let dialogContainer = new createjs.Container();

		let x1 = SCREEN_WIDTH_CENTER - 91;
		let y1 = SCREEN_HEIGHT_CENTER - 16;
		let x2 = x1 + 182;
		let y2 = y1 + 32;

		drawBox(assets, dialogContainer, GameColors, x1, y1, x2, y2);

		playerHeadlineText = outTextXYAsText(GameColors.WHITE, "", x1 + 3, y1 + 3);
	    playerHeadlineText.shadow = new createjs.Shadow(GameColors.DARKGRAY, 1, 1, 0);
		setCurrentPlayerHeadlineText();
		dialogContainer.addChild(playerHeadlineText);

//      DrawFrame(x[1]+4,y[1]+14,x[2]-4,y[2]-4);
		drawFrame(dialogContainer, GameColors, x1 + 4, y1 + 14, x2 - 4, y2 - 4, GameColors.DARKGRAY);

/*
    SetFillStyle(SolidFill,DarkGray);
    bar(x[1]+5,y[1]+15,x[2]-5,y[2]-5);
*/

//		OutTextXY(x[1]+7,y[1]+17,str+'_');
		playerNameText = outTextXYAsText(GameColors.WHITE, "", x1 + 7, y1 + 17, "left", GameColors.BLACK);
	    playerNameText.shadow = new createjs.Shadow(GameColors.BLACK, 2, 2, 0);
		updatePlayerNameText();
		dialogContainer.addChild(playerNameText);

		return dialogContainer;
	}

	function setCurrentPlayerHeadlineText() {
		playerHeadlineText.text = "Name for Player " + (playerIndex + 1);
		playerHeadlineText.color = playerColorTable[playerIndex];
	}

	function updatePlayerNameText() {
		playerNameText.text = playerName + "_";
	}

	function setPlayerIndex(index) {
		playerIndex = index;
		playerName = "";
		updatePlayerNameText();
		setCurrentPlayerHeadlineText();
	}

    function onKeyDown(stage, key) {
    	// BACKSPACE is not triggered by onKeyPress, because we "preventDefault" in the GameEngine to suppress the Browser's "back" functionality.
    	if (key === Keys.BACKSPACE) {
    		if (playerName.length > 0) {
    			playerName = playerName.substring(0, playerName.length - 1);
	    		updatePlayerNameText();
    		}
    	}
    }

    function onKeyPress(stage, key) {
		// GAMESET.PAS accepts the six Danish letters encoded in DOS code page 850.
		const character = String.fromCharCode(key);
		if (playerName.length < 18 && /^[A-Za-z0-9 .\u00e6\u00c6\u00f8\u00d8\u00e5\u00c5]$/.test(character)) {
			playerName += character;
			updatePlayerNameText();
		}
        if (key === Keys.ENTER && playerName.length > 0) {
        	onDone(playerName);
        }
	}
}