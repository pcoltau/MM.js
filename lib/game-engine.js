"use strict";

// Global game engine state and definitions
let gameEngine = {
    onInit: null,
    onTick: null,
    onKeyDown: null,
    onKeyUp: null,
    // will only trigger for printable characters
    onKeyPress: null,
    isKeyDown: {},
    assets: [],
    data: []
};

(function() {
    let stage;
    let restart;

    gameEngine.stop = function stop(onRestart) {
        restart = onRestart;
        gameEngine.isKeyDown = {};
        // Finish the final stage update and Ticker's bookkeeping before reset.
        queueMicrotask(() => createjs.Ticker.reset());
    };

    function onLoad() {
        stage = new createjs.Stage("mm-canvas");
        // Hack: http://stackoverflow.com/questions/6672870/easeljs-line-fuzzine
        stage.regX = -0.5;
        stage.regY = -0.5;
        let canvas = document.getElementById("mm-canvas");
        canvas.width = SCREEN_WIDTH;
        canvas.height = SCREEN_HEIGHT;

        createjs.Ticker.on("tick", tick);
        createjs.Ticker.timingMode = createjs.Ticker.RAF;

        let context = canvas.getContext("2d");

        loadAssets(context);
    }

    function loadAssets(context) {
        let loader = new createjs.LoadQueue(false);

        loader.addEventListener("complete", function() {
            if (gameEngine.onInit) {
                gameEngine.onInit(stage, loader, context);
            } else {
                console.error("You have not defined an init function on 'gameEngine'!");
            }
        });
        loader.loadManifest(gameEngine.assets, true);
    }

    function tick(event) {
        if (gameEngine.onInit) {
            gameEngine.onTick(stage, event.delta / 1000);
        } else {
            console.error("No onTick function registered on 'gameEngine'");
        }

        stage.update(event); // important!!
    }

    function onKeyDown(event) {
        // A held key can keep repeating across Quit, even if another key restarts.
        // A fresh press is valid even when focus loss hid the preceding keyup.
        if (event.repeat && !gameEngine.isKeyDown[event.which]) {
            event.preventDefault();
            return;
        }
        if (restart) {
            event.preventDefault();
            if (event.isComposing) return;
            restart();
            restart = null;
            createjs.Ticker.on("tick", tick);
            return;
        }
        gameEngine.isKeyDown[event.which] = true;
        if (gameEngine.onKeyDown) {
            gameEngine.onKeyDown(stage, event.which, event.repeat);
        }
        if (event.which === Keys.BACKSPACE || event.which === Keys.TAB) {
            // disable "back" and "tab" in the browser. HOWEVER, it also prevents onKeyPress to be fired! 
            event.preventDefault();
        }
    }

    function onKeyUp(event) {
        if (!gameEngine.isKeyDown[event.which]) return;
        delete gameEngine.isKeyDown[event.which];
        if (gameEngine.onKeyUp) {
            gameEngine.onKeyUp(stage, event.which);
        }
    }

    function onKeyPress(event) {
        if (gameEngine.onKeyPress) {
            gameEngine.onKeyPress(stage, event.which);
        }
    }

    window.onload = onLoad;
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("keypress", onKeyPress);
}());
