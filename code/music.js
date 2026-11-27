/*
* Background music player.
*
* Uses plain HTML5 <audio> elements with looping. This works in every
* modern browser (Chrome, Edge, Firefox, Safari and their mobile versions),
* unlike the old MIDI.js implementation.
*
* Browsers do not allow audio to start until the user has interacted with
* the page, so when play() is rejected we remember the requested track and
* start it on the first click, touch or key press.
*/

var musicFiles = {
	"title" : "sounds/smwtitle.mp3",
	"map" : "sounds/smb3map1.mp3",
	"background" : "sounds/mapmusic.mp3",
	"overground" : "sounds/mapmusic.mp3",
	"underground" : "sounds/mapmusic.mp3",
	"castle" : "sounds/mapmusic.mp3"
};

Mario.MusicVolume = 0.6;
Mario.CurrentMusic = null;
Mario.MusicUnlocked = false;

(function() {
	var elements = {};
	var unlockBound = false;
	var primed = false;

	function getElement(name) {
		if (!elements[name]) {
			var audio = new Audio();
			audio.src = musicFiles[name];
			audio.loop = true;
			audio.preload = "auto";
			audio.volume = Mario.MusicVolume;
			audio.setAttribute("playsinline", "");
			audio.setAttribute("webkit-playsinline", "");
			audio.addEventListener("error", function() {
				console.error("Cannot play music track " + name + " (" + musicFiles[name] + ").");
			}, false);
			elements[name] = audio;
		}
		return elements[name];
	}

	function startAudio(audio) {
		var promise;

		try {
			promise = audio.play();
		} catch (error) {
			handlePlayError(error);
			return;
		}

		if (promise && typeof promise.then === "function") {
			promise.then(function() {
				Mario.MusicUnlocked = true;
			}, function(error) {
				handlePlayError(error);
			});
		} else {
			Mario.MusicUnlocked = true;
			// Very old browsers do not return a promise from play(), so
			// check once whether playback actually started.
			setTimeout(function() {
				if (audio.paused) {
					Mario.MusicUnlocked = false;
					scheduleUnlock();
				}
			}, 500);
		}
	}

	function handlePlayError(error) {
		// NotAllowedError means the browser is waiting for a user gesture.
		// AbortError usually means the track was paused while starting.
		if (!error || error.name === "NotAllowedError" || error.name === "AbortError") {
			scheduleUnlock();
			return;
		}
		console.error("Cannot play background music: ", error);
	}

	function removeUnlockListeners() {
		document.removeEventListener("pointerdown", onFirstGesture, true);
		document.removeEventListener("mousedown", onFirstGesture, true);
		document.removeEventListener("touchstart", onFirstGesture, true);
		document.removeEventListener("keydown", onFirstGesture, true);
		document.removeEventListener("click", onFirstGesture, true);
		unlockBound = false;
	}

	function onFirstGesture() {
		removeUnlockListeners();

		// Browsers require the first play() to happen inside a real user
		// gesture. This handler runs in the capture phase, so it executes
		// before the game processes the key press.
		if (Mario.CurrentMusic && Mario.CurrentMusic.paused) {
			startAudio(Mario.CurrentMusic);
		}

		// Safari (iOS) can require every audio element to be started once
		// from a gesture. Prime the other tracks silently so later state
		// changes can play them without another interaction.
		if (!primed) {
			primed = true;
			for (var name in elements) {
				if (elements[name] === Mario.CurrentMusic) {
					continue;
				}
				primeElement(elements[name]);
			}
		}
	}

	function primeElement(audio) {
		var promise;

		audio.muted = true;
		try {
			promise = audio.play();
		} catch (error) {
			audio.muted = false;
			return;
		}

		if (promise && typeof promise.then === "function") {
			promise.then(function() {
				// The track may have become the active one while priming.
				if (audio === Mario.CurrentMusic) {
					audio.muted = false;
					return;
				}
				audio.pause();
				audio.currentTime = 0;
				audio.muted = false;
			}, function() {
				audio.muted = false;
			});
		} else if (audio !== Mario.CurrentMusic) {
			audio.pause();
			audio.currentTime = 0;
			audio.muted = false;
		} else {
			audio.muted = false;
		}
	}

	function scheduleUnlock() {
		if (unlockBound) {
			return;
		}
		unlockBound = true;
		document.addEventListener("pointerdown", onFirstGesture, true);
		document.addEventListener("mousedown", onFirstGesture, true);
		document.addEventListener("touchstart", onFirstGesture, true);
		document.addEventListener("keydown", onFirstGesture, true);
		document.addEventListener("click", onFirstGesture, true);
	}

	Mario.PlayMusic = function(name) {
		if (!(name in musicFiles)) {
			console.error("Cannot play music track " + name + " as i have no data for it.");
			return;
		}

		var audio = getElement(name);
		if (Mario.CurrentMusic && Mario.CurrentMusic !== audio) {
			Mario.CurrentMusic.pause();
			try {
				Mario.CurrentMusic.currentTime = 0;
			} catch (error) {
				// Some browsers throw if the track has not loaded yet.
			}
		}
		Mario.CurrentMusic = audio;
		audio.muted = false;

		// Calling play() on an already playing track would restart it.
		if (audio.paused) {
			startAudio(audio);
		}
	};

	Mario.StopMusic = function() {
		if (Mario.CurrentMusic) {
			Mario.CurrentMusic.pause();
			try {
				Mario.CurrentMusic.currentTime = 0;
			} catch (error) {
				// Ignore: the track may not have loaded yet.
			}
			Mario.CurrentMusic = null;
		}
	};

	Mario.SetMusicVolume = function(volume) {
		Mario.MusicVolume = Math.max(0, Math.min(1, volume));
		for (var name in elements) {
			elements[name].volume = Mario.MusicVolume;
		}
	};

	// If the browser paused the music while the tab was hidden, try to
	// resume it when the player comes back.
	document.addEventListener("visibilitychange", function() {
		if (!document.hidden && Mario.CurrentMusic && Mario.CurrentMusic.paused) {
			startAudio(Mario.CurrentMusic);
		}
	}, false);
})();

Mario.PlayTitleMusic = function() {
	Mario.PlayMusic("title");
};

Mario.PlayMapMusic = function() {
	Mario.PlayMusic("map");
};

Mario.PlayOvergroundMusic = function() {
	Mario.PlayMusic("background");
};

Mario.PlayUndergroundMusic = function() {
	Mario.PlayMusic("underground");
};

Mario.PlayCastleMusic = function() {
	Mario.PlayMusic("castle");
};
