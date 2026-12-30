"use strict";

let gameAudio;

function playGameSound(hz, durationMs) {
	if (!gameAudio || gameAudio.state !== "running") return;
	// Serialize the short PC speaker clicks when several dots bounce in one frame.
	let start = Math.max(gameAudio.currentTime, playGameSound.nextTime || 0);
	let stop = start + durationMs / 1000;
	let oscillator = gameAudio.createOscillator();
	let volume = gameAudio.createGain();
	oscillator.type = "square";
	oscillator.frequency.value = hz;
	volume.gain.value = 0.05;
	oscillator.connect(volume);
	volume.connect(gameAudio.destination);
	oscillator.start(start);
	oscillator.stop(stop);
	playGameSound.nextTime = stop;
}

function enableGameAudio() {
	if (!window.AudioContext) return;
	if (!gameAudio) gameAudio = new AudioContext();
	if (gameAudio.state === "suspended") gameAudio.resume();
}

function stopGameAudio() {
	if (gameAudio) gameAudio.close();
	gameAudio = undefined;
	playGameSound.nextTime = 0;
}
