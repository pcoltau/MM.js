"use strict";

let Transitions = {
    stopped: "stopped",
    fadeIn: "fadeIn",
    running: "running",
    fadeOut: "fadeOut",
    showDialog: "showDialog",
    hideDialog: "hideDialog",
    preFadeIn: "preFadeIn", // a one-tick transition before fading in (likely after a fadeOut)
    preRunning: "preRunning" // a one-tick transition before running (likely after a showDialog)
}

let game = {
     // These objects are expected to be on the form (* are optional): { container, onTick*, onKeyDown*, onKeyUp*, onKeyPress*, onShow* } 
    menuObj: null,
    optionsObj: null,
    aboutObj: null,
    gameSetupObj: null,
    gameObj: null,
    currentState: "menuObj", // A reference to the *Obj letiables above (it is a reference so we can recreate the *Obj in a different resolution if needed)
    nextState: null,
    currentTransition: Transitions.preFadeIn,
    fadingLayer: null,
    fadingEnabled: true
};

gameEngine.onInit = function onInit(stage, assets, context) {
    let wepList = readEncodedFile(assets.getResult("wep", true));
    let itemList = readEncodedFile(assets.getResult("item", true));
    let typeList = readEncodedTypeFile(assets.getResult("type", true));
    let configList = readConfigFile(assets.getResult("config", false));

    function resize(mode) {
        setVideoMode(stage.canvas, mode);
        if (game.fadingLayer) {
            game.fadingLayer.graphics.clear().beginFill("black").drawRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT).endFill();
            game.fadingLayer.cache(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
        }
    }

    game.optionsObj = createOptions(createOptionsGraphics(assets), configList, resize, applied => {
        if (applied) {
            game.fadingEnabled = configList.Fading;
            // Each screen captures its dimensions and gameplay settings at construction.
            createGameObjects(assets, 1);
        }
        game.currentTransition = Transitions.fadeOut;
        game.nextState = "menuObj";
    });
    resize(configList.Resolution);
    game.fadingEnabled = configList.Fading;

    createGameObjects(assets);

    game.restart = function restart() {
        stage.removeAllChildren();
        createGameObjects(assets);
        game.currentState = "menuObj";
        game.currentTransition = Transitions.preFadeIn;
        game.fadingLayer.alpha = game.fadingEnabled ? 1 : 0;
        stage.addChild(game.menuObj.container, game.fadingLayer);
    };

    if (game.currentState) {
        // <begin> FOR TESTING:
        if (game.currentState === "gameObj") {
            game.gameObj.initGame(["test1", "test2", "test3", "test4"], null);
        }
        // <end> FOR TESTING
        let currentObj = game[game.currentState];
        stage.addChild(currentObj.container);
        if (currentObj.onShow) {
            currentObj.onShow();
        }
    }

    // FadingLayer is just a black layer put on top of the stage content. The alpha channel then controls the fading in/out.
    game.fadingLayer = new createjs.Shape();
    game.fadingLayer.graphics.beginFill("black").drawRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT).endFill();
    game.fadingLayer.cache(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    stage.addChild(game.fadingLayer);
    if (!game.fadingEnabled) {
        game.fadingLayer.alpha = 0;
    }
    
    function createGameObjects(assets, selection = 0) {
        const previous = game.gameSetupObj?.getSettings();
        if (previous) {
            configList.Players = previous.numPlayers;
            configList.Rounds = previous.numRounds;
            configList.WinCondit = previous.winCon + 1;
        }
        game.menuObj = createMenu(onSelectMainMenuItem, assets, selection);
        game.aboutObj = createAbout(onExitAbout, assets);
        game.gameSetupObj = createGameSetup(onGameSetupDone, onExitGameSetup, assets, configList);
        game.gameObj = createGame({ wepList, itemList, typeList }, onExitGame, assets, context, configList);

        function onSelectMainMenuItem(menuItemIndex) {
            switch (menuItemIndex) {
                case 0: // Start Game
                    game.currentTransition = Transitions.fadeOut;
                    game.nextState = "gameSetupObj";
                    break;
                case 1: // Options
                    game.currentTransition = Transitions.fadeOut;
                    game.nextState = "optionsObj";
                    break;
                case 2: // About
                    game.currentTransition = Transitions.showDialog;
                    game.nextState = "aboutObj";
                    break;
                case 3: // Exit
                    game.currentTransition = Transitions.fadeOut;
                    game.nextState = "quit";
                    break;
            }
        }

        function onExitAbout() {
            game.currentTransition = Transitions.hideDialog;
            game.nextState = "menuObj";
        }

        function onExitGameSetup() {
            game.currentTransition = Transitions.fadeOut;
            game.nextState = "menuObj";
        }

        function onGameSetupDone(playerNames) {
            game.currentTransition = Transitions.fadeOut;
            game.nextState = "gameObj";
            game.gameObj.initGame(playerNames, game.gameSetupObj.getSettings());
        }

        function onExitGame() {
            game.currentTransition = Transitions.fadeOut;
            game.nextState = "menuObj";
        }
    }
}

gameEngine.onTick = function onTick(stage, deltaInSeconds) {
    // The ticker starts before the asset loader calls onInit.
    if (!game.fadingLayer) return;

    if (game.nextState === "quit") {
        if (game.fadingEnabled) {
            game.fadingLayer.alpha += deltaInSeconds * 1000 / FADE_OUT_MS;
            if (game.fadingLayer.alpha < 1) return;
        }
        game.currentTransition = Transitions.stopped;
        game.currentState = game.nextState = null;
        stage.removeAllChildren();
        stage.addChild(createFarewell());
        stopGameAudio();
        gameEngine.stop(game.restart);
        return;
    }

    function enterRunning() {
        game.currentTransition = Transitions.running;
        game[game.currentState]?.onVisible?.();
    }
    if (!game.fadingEnabled && (game.currentTransition === Transitions.fadeIn || game.currentTransition === Transitions.fadeOut)) {
        game.fadingLayer.alpha = 0;
        if (game.currentTransition === Transitions.fadeOut) {
            if (changeToNextState(stage)) {
                game.currentTransition = Transitions.preRunning;
            }
            else {
                game.currentTransition = Transitions.running;
            }
        }
        else {
            game.currentTransition = Transitions.running;
        }
        return;
    }
    switch(game.currentTransition) {
        case Transitions.running:
            if (game.currentState) {
                let currentObj = game[game.currentState];
                if (currentObj.onTick) {
                    currentObj.onTick(stage, deltaInSeconds);
                }
            }
            break;
        case Transitions.fadeIn:
            let decrement = deltaInSeconds * 1000 / FADE_IN_MS;
            if (game.fadingLayer.alpha - decrement > 0) {
                game.fadingLayer.alpha -= decrement;
            }
            else {
                game.fadingLayer.alpha = 0;
                enterRunning();
            }
            break;
        case Transitions.fadeOut:
            let increment = deltaInSeconds * 1000 / FADE_OUT_MS;
            if (game.fadingLayer.alpha + increment < 1) {
                game.fadingLayer.alpha += increment;
            }
            else {
                game.fadingLayer.alpha = 1;
                if (changeToNextState(stage)) {
                    game.currentTransition = Transitions.preFadeIn;
                }
                else {
                    game.currentTransition = Transitions.fadeIn;
                }
            }
            break;
        case Transitions.showDialog:
        case Transitions.hideDialog:
            if (changeToNextState(stage)) {
                game.currentTransition = Transitions.preRunning;
            }
            else {
                game.currentTransition = Transitions.running;
            }
            break;
        case Transitions.preFadeIn:
            game.currentTransition = Transitions.fadeIn;
            break;
        case Transitions.preRunning:
            enterRunning();
            break;
    }

    function changeToNextState(stage) {
        let onShowCalled = false;
        if (game.nextState) {
            // remove the current container, unless we are showing a dialog
            if (game.currentTransition !== Transitions.showDialog) {
                let currentObj = game[game.currentState];
                stage.removeChild(currentObj.container);
            }
            // add the new container, unless we are hiding a dialog
            if (game.currentTransition !== Transitions.hideDialog) {
                let nextObj = game[game.nextState];
                let lastIndex = stage.numChildren - 1;
                stage.addChildAt(nextObj.container, lastIndex); // adds the container "under" the fadingLayer 
                //  trigger onShow(), if available
                if (nextObj.onShow) {
                    nextObj.onShow();
                    onShowCalled = true;
                }
            }
            game.currentState = game.nextState;
            game.nextState = null;
        }
        return onShowCalled;
    }
}

gameEngine.onKeyDown = function onKeyDown(stage, key, repeat) {
    if (game.currentState && game.currentTransition === Transitions.running) {
        let currentObj = game[game.currentState];
        if (currentObj?.onKeyDown) {
            currentObj.onKeyDown(stage, key, repeat);
        }
    }
}

gameEngine.onKeyUp = function onKeyUp(stage, key) {
    if (game.currentState && game.currentTransition === Transitions.running) {
        let currentObj = game[game.currentState];
        if (currentObj?.onKeyUp) {
            currentObj.onKeyUp(stage, key);
        }
    }
}

gameEngine.onKeyPress = function onKeyPress(stage, key) {
    if (game.currentState && game.currentTransition === Transitions.running) {
        let currentObj = game[game.currentState];
        if (currentObj?.onKeyPress) {
            currentObj.onKeyPress(stage, key);
        }
    }
}