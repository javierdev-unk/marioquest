/**
 * MarioQuiz — Lógica de la plataforma
 *
 * Controla la portada, la configuración, el modal de jugador, el HUD,
 * el quiz del hongo y el montaje del juego. No modifica las reglas de
 * Mario: solo observa sus estados y envía órdenes al adaptador.
 *
 * Protocolo con el adaptador (mario-play.html):
 *   Juego -> interfaz: source: "marioquiz", type: ready | state | stats |
 *                      level-complete | quiz-request | win | lose
 *   Interfaz -> juego: source: "marioquiz", type: start | pause | mute |
 *                      key | quiz-result
 *
 * Para usar otro juego: Quest.useGame(adaptador) con mount(container)
 * y una función de limpieza opcional devuelta por mount().
 */

(function () {
    "use strict";

    var STORAGE_KEY = "marioquiz.session";
    var SETTINGS_KEY = "marioquiz.settings";
    var QUIZ_SECONDS = 10;

    var WORLDS = [
        "La chispa",
        "El sendero",
        "El puente",
        "La cueva",
        "La torre",
        "Las ruinas",
        "El castillo",
        "El rescate"
    ];

    var state = {
        player: "",
        topic: "Bases de datos",
        difficulty: "Intermedio",
        level: 1,
        maxLevel: WORLDS.length,
        running: false,
        paused: false,
        muted: false,
        gameState: "loading",
        lives: 3,
        coins: 0,
        power: "Pequeño"
    };

    var quiz = {
        active: false,
        answered: false,
        item: "Hongo",
        remaining: QUIZ_SECONDS,
        timer: null,
        finishTimer: null,
        lastQuestion: ""
    };

    var settings = {
        touch: "auto",       // auto | on | off
        vibration: true
    };

    var dom = {};
    var lastFocused = null;
    var resultsOpen = false;
    var toastTimer = null;
    var gameAdapter = null;
    var gameCleanup = null;
    var gameFrame = null;

    /* Estado de las teclas virtuales (teclado físico + controles táctiles). */
    var keyHolders = {};
    var joystickDirection = 0;
    var firePulseTimer = null;
    var menuResume = false;
    var fakeFullscreen = false;
    var activePointer = null;

    /* =====================================================
       Utilidades
       ===================================================== */

    function $(selector, root) {
        return (root || document).querySelector(selector);
    }

    function $$(selector, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(selector));
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function showToast(message) {
        dom.toast.textContent = message;
        dom.toast.classList.add("is-visible");
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () {
            dom.toast.classList.remove("is-visible");
        }, 2200);
    }

    function sendToGame(type, extra) {
        if (!gameFrame || !gameFrame.contentWindow) {
            return;
        }

        var message = { source: "marioquiz", type: type };
        var key;

        if (extra) {
            for (key in extra) {
                if (Object.prototype.hasOwnProperty.call(extra, key)) {
                    message[key] = extra[key];
                }
            }
        }

        gameFrame.contentWindow.postMessage(message, "*");
    }

    function focusGame() {
        if (!gameFrame || typeof gameFrame.focus !== "function") {
            return;
        }
        try {
            gameFrame.focus();
        } catch (error) {
            // El foco es una mejora, no un requisito.
        }
    }

    /* =====================================================
       Entrada: teclado virtual y controles táctiles
       ===================================================== */

    function vibrate(pattern) {
        var activation = navigator.userActivation;
        var allowed = !activation || activation.isActive || activation.hasBeenActive;

        if (settings.vibration && navigator.vibrate && allowed) {
            try {
                navigator.vibrate(pattern);
            } catch (error) {
                // La vibración es opcional.
            }
        }
    }

    function acquireKey(code, source) {
        var entry = keyHolders[code] || (keyHolders[code] = { sources: {}, down: false });
        var wasEmpty = Object.keys(entry.sources).length === 0;

        entry.sources[source] = true;
        if (wasEmpty && !entry.down) {
            entry.down = true;
            sendToGame("key", { keyCode: code, down: true });
        }
    }

    function releaseKey(code, source) {
        var entry = keyHolders[code];

        if (!entry || !entry.sources[source]) {
            return;
        }

        delete entry.sources[source];
        if (!Object.keys(entry.sources).length && entry.down) {
            entry.down = false;
            sendToGame("key", { keyCode: code, down: false });
        }
    }

    function releaseAllKeys() {
        Object.keys(keyHolders).forEach(function (code) {
            var entry = keyHolders[code];
            Object.keys(entry.sources).forEach(function (source) {
                delete entry.sources[source];
            });
            if (entry.down) {
                entry.down = false;
                sendToGame("key", { keyCode: Number(code), down: false });
            }
        });

        joystickDirection = 0;
        activePointer = null;
        window.clearTimeout(firePulseTimer);
        firePulseTimer = null;

        if (dom.joystick) {
            dom.joystick.classList.remove("is-active");
        }
        if (dom.joystickKnob) {
            dom.joystickKnob.style.transform = "translate(-50%, -50%)";
        }
        $$(".touch-btn", dom.touchLayer || document).forEach(function (button) {
            button.classList.remove("is-pressed");
        });
    }

    function setJoystickDirection(code) {
        if (code === joystickDirection) {
            return;
        }
        if (joystickDirection) {
            releaseKey(joystickDirection, "joystick");
        }
        joystickDirection = code || 0;
        if (joystickDirection) {
            acquireKey(joystickDirection, "joystick");
        }
    }

    function isFullscreen() {
        return fakeFullscreen || Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    }

    function touchActive() {
        var coarsePointer = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
        return settings.touch === "on" ||
            (settings.touch === "auto" && (coarsePointer || isFullscreen()));
    }

    /* En pantalla completa nativa la media query de orientación puede quedarse
       desactualizada al rotar. Medimos el escenario real y lo reflejamos en una
       clase para que el CSS horizontal se aplique siempre. */
    function updateStageLayout() {
        var width = window.innerWidth || document.documentElement.clientWidth || 0;
        var height = window.innerHeight || document.documentElement.clientHeight || 0;
        document.body.classList.toggle("is-landscape-stage", width > height * 1.1);
    }

    function updateTouchUi() {
        var show = touchActive();

        var visible = show || isFullscreen();

        document.body.classList.toggle("is-touch-mode", show);
        if (dom.touchLayer) {
            dom.touchLayer.setAttribute("aria-hidden", show ? "false" : "true");
        }
        if (dom.stageHud) {
            dom.stageHud.hidden = !visible;
        }
        if (dom.btnGameMenu) {
            // En pantalla completa el menú es la única salida visible.
            dom.btnGameMenu.hidden = !visible;
        }
        if (dom.menuTouch) {
            dom.menuTouch.textContent = "Controles táctiles: " + (
                settings.touch === "on" ? "visibles" : (settings.touch === "off" ? "ocultos" : "automáticos")
            );
        }
        if (dom.menuVibration) {
            dom.menuVibration.textContent = "Vibración: " + (settings.vibration ? "activada" : "desactivada");
        }
        if (dom.menuFullscreen) {
            dom.menuFullscreen.textContent = isFullscreen() ? "Salir de pantalla completa" : "Pantalla completa";
        }
        if (dom.menuSound) {
            dom.menuSound.textContent = "Sonido: " + (state.muted ? "silenciado" : "activado");
        }
        if (dom.menuPause) {
            dom.menuPause.textContent = state.paused ? "Reanudar juego" : "Pausar juego";
        }

        updateStageLayout();
    }

    function saveSettings() {
        try {
            window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch (error) {
            // El almacenamiento puede estar deshabilitado.
        }
    }

    function loadSettings() {
        var saved = null;

        try {
            saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || "null");
        } catch (error) {
            saved = null;
        }

        if (saved) {
            if (saved.touch === "on" || saved.touch === "off" || saved.touch === "auto") {
                settings.touch = saved.touch;
            }
            if (typeof saved.vibration === "boolean") {
                settings.vibration = saved.vibration;
            }
        }
    }

    /* =====================================================
       Configuración y persistencia
       ===================================================== */

    function readSetup() {
        var difficulty = $('input[name="difficulty"]:checked', dom.setupForm);

        state.topic = dom.topic.value || "Bases de datos";
        state.difficulty = difficulty ? difficulty.value : "Intermedio";
    }

    function updateStartSummary() {
        dom.startSummary.textContent = state.topic + " · " + state.difficulty + " · 8 mundos";
    }

    function saveSession() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                player: state.player,
                topic: state.topic,
                difficulty: state.difficulty
            }));
        } catch (error) {
            // El almacenamiento puede estar deshabilitado; la interfaz sigue funcionando.
        }
    }

    function restoreSession() {
        var saved = null;

        try {
            saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
        } catch (error) {
            saved = null;
        }

        if (saved) {
            if (saved.player) {
                state.player = String(saved.player).slice(0, 18);
                dom.playerName.value = state.player;
            }
            if (saved.topic) {
                var topicExists = Array.prototype.some.call(dom.topic.options, function (option) {
                    return option.value === saved.topic;
                });
                if (topicExists) {
                    dom.topic.value = saved.topic;
                }
            }
            checkRadio("difficulty", saved.difficulty);
        }

        readSetup();
    }

    function checkRadio(name, value) {
        if (!value) {
            return;
        }
        var inputs = $$('input[name="' + name + '"]', dom.setupForm);
        inputs.forEach(function (input) {
            if (input.value === value) {
                input.checked = true;
            }
        });
    }

    /* =====================================================
       Modales
       ===================================================== */

    function openModal(id) {
        lastFocused = document.activeElement;
        $$(".modal", dom.modalRoot).forEach(function (modal) {
            modal.hidden = modal.id !== id;
        });
        dom.modalRoot.hidden = false;
        document.body.classList.add("modal-open");

        var modal = document.getElementById(id);
        var target = modal.querySelector("[data-autofocus]") ||
            modal.querySelector("button, input, select, a[href]");

        window.setTimeout(function () {
            if (target && !modal.hidden) {
                target.focus();
            }
        }, 60);
    }

    function closeModal() {
        if (dom.modalRoot.hidden) {
            return;
        }

        dom.modalRoot.hidden = true;
        $$(".modal", dom.modalRoot).forEach(function (modal) {
            modal.hidden = true;
        });
        document.body.classList.remove("modal-open");
        resultsOpen = false;

        if (lastFocused && typeof lastFocused.focus === "function" && lastFocused !== document.body) {
            try {
                lastFocused.focus();
            } catch (error) {
                // El elemento pudo desaparecer; no es un problema.
            }
        }
        lastFocused = null;
    }

    function trapFocus(event) {
        if (event.key !== "Tab" || dom.modalRoot.hidden) {
            return;
        }

        var modal = $(".modal:not([hidden])", dom.modalRoot);
        if (!modal) {
            return;
        }

        var focusables = $$('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])', modal)
            .filter(function (element) {
                return element.offsetParent !== null;
            });

        if (!focusables.length) {
            return;
        }

        var first = focusables[0];
        var last = focusables[focusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }

    function openStartModal() {
        readSetup();
        updateStartSummary();
        dom.nameError.hidden = true;
        if (state.player) {
            dom.playerName.value = state.player;
        }
        openModal("start-modal");
    }

    function openResults(victory) {
        if (resultsOpen) {
            return;
        }
        resultsOpen = true;

        dom.resultEyebrow.textContent = victory ? "Aventura completada" : "Aventura finalizada";
        dom.resultTitle.textContent = victory ? "¡Has rescatado a la princesa!" : "Cada intento te hace mejor.";
        dom.resultLevel.textContent = state.level + "/" + state.maxLevel;
        dom.resultCoins.textContent = String(state.coins);
        dom.resultPlayer.textContent = state.player || "Jugador";
        dom.resultNote.textContent = "Tema: " + state.topic + " · Dificultad: " + state.difficulty;

        openModal("result-modal");
    }

    /* =====================================================
       Progreso y HUD
       ===================================================== */

    function buildHudProgress() {
        dom.hudProgress.innerHTML = "";
        for (var i = 0; i < state.maxLevel; i++) {
            dom.hudProgress.appendChild(document.createElement("span"));
        }
    }

    function renderHomeRail(world) {
        dom.homeRail.innerHTML = "";

        WORLDS.forEach(function (name, index) {
            var number = index + 1;
            var item = document.createElement("li");
            item.className = "level";

            if (number < world) {
                item.classList.add("is-done");
            } else if (number === world) {
                item.classList.add("is-current");
                item.setAttribute("aria-current", "step");
            }

            var dot = document.createElement("span");
            dot.className = "level-dot";
            dot.textContent = number < world ? "✓" : String(number);

            var label = document.createElement("span");
            label.className = "level-name";
            label.textContent = "Mundo " + number + " · " + name;

            item.appendChild(dot);
            item.appendChild(label);
            dom.homeRail.appendChild(item);
        });
    }

    function setWorld(world) {
        var next = clamp(Number(world) || 1, 1, state.maxLevel);
        state.level = next;

        var segments = dom.hudProgress.children;
        for (var i = 0; i < segments.length; i++) {
            segments[i].classList.toggle("is-filled", i < next);
        }

        dom.hudLevel.textContent = "Mundo " + next + " de " + state.maxLevel;
        dom.hudProgress.setAttribute("aria-valuenow", String(next));
        dom.stageHudWorld.textContent = "Mundo " + next + "/" + state.maxLevel;
        renderHomeRail(next);
    }

    function syncWorld(world) {
        var next = clamp(Number(world) || 1, 1, state.maxLevel);

        if (next > state.level) {
            setWorld(next);
            showToast("¡Mundo " + next + " alcanzado!");
        }
    }

    function updateStats(stats) {
        if (!stats) {
            return;
        }

        if (typeof stats.lives === "number") {
            state.lives = Math.max(0, stats.lives);
            dom.hudLives.textContent = String(state.lives);
            dom.stageHudLives.textContent = String(state.lives);
        }
        if (typeof stats.coins === "number") {
            state.coins = Math.max(0, stats.coins);
            dom.hudCoins.textContent = String(state.coins);
            dom.stageHudCoins.textContent = String(state.coins);
        }
        if (stats.power) {
            state.power = stats.power;
            dom.hudPower.textContent = stats.power;
        }
        if (typeof stats.world === "number") {
            syncWorld(stats.world);
        }
    }

    function updateHud() {
        dom.hudTopic.textContent = state.topic + " · " + state.difficulty;
        dom.hudPlayer.textContent = state.player || "Jugador";
        dom.hudAvatar.textContent = (state.player || "J").trim().charAt(0).toUpperCase();
        dom.hudLives.textContent = String(state.lives);
        dom.hudCoins.textContent = String(state.coins);
        dom.hudPower.textContent = state.power;
        dom.stageHudLives.textContent = String(state.lives);
        dom.stageHudCoins.textContent = String(state.coins);
    }

    /* =====================================================
       Quiz del hongo
       ===================================================== */

    function chooseQuestion() {
        var bank = window.QuizBank || {};
        var topic = bank[state.topic] || bank["Personalizado"] || [];
        var matching = [];
        var pool;
        var candidates;
        var i;

        if (!topic.length) {
            return null;
        }

        for (i = 0; i < topic.length; i++) {
            if (topic[i].level === state.difficulty) {
                matching.push(topic[i]);
            }
        }

        pool = matching.length >= 2 ? matching : topic;
        candidates = [];

        for (i = 0; i < pool.length; i++) {
            if (pool[i].q !== quiz.lastQuestion) {
                candidates.push(pool[i]);
            }
        }

        if (!candidates.length) {
            candidates = pool;
        }

        var chosen = candidates[Math.floor(Math.random() * candidates.length)];
        quiz.lastQuestion = chosen.q;
        return chosen;
    }

    function shuffledOptions(question) {
        var items = question.options.map(function (text, index) {
            return { text: text, correct: index === question.answer };
        });
        var i;
        var j;
        var temp;

        for (i = items.length - 1; i > 0; i--) {
            j = Math.floor(Math.random() * (i + 1));
            temp = items[i];
            items[i] = items[j];
            items[j] = temp;
        }

        return items;
    }

    function renderQuizTimer(startedAt) {
        var left = Math.max(0, QUIZ_SECONDS - (Date.now() - startedAt) / 1000);
        var urgent = left <= 3;

        quiz.remaining = left;
        dom.quizTimer.textContent = String(Math.ceil(left));
        dom.quizTimer.classList.toggle("is-urgent", urgent);
        dom.quizTimebarFill.style.transform = "scaleX(" + (left / QUIZ_SECONDS) + ")";
        dom.quizTimebarFill.classList.toggle("is-urgent", urgent);
        dom.quizTimebar.setAttribute("aria-valuenow", String(Math.ceil(left)));
    }

    function startQuiz(item) {
        if (quiz.active || !state.running) {
            return;
        }
        if (!dom.gameMenu.hidden) {
            closeGameMenu();
        }

        quiz.active = true;
        quiz.answered = false;
        quiz.item = item || "Hongo";

        // El juego se detiene desde el primer momento del quiz.
        sendToGame("pause", { paused: true });

        var question = chooseQuestion();
        if (!question) {
            finishQuiz(true);
            return;
        }

        dom.quizBadge.textContent = quiz.item + " · " + state.topic;
        dom.quizHint.textContent = state.topic + " · " + state.difficulty +
            ". El juego está en pausa: responde antes de que se acabe el tiempo para conseguir el poder.";
        dom.quizTitle.textContent = question.q;
        dom.quizFeedback.hidden = true;
        dom.quizFeedback.className = "quiz-feedback";
        dom.quizSkip.hidden = false;
        dom.quizOptions.innerHTML = "";

        var options = shuffledOptions(question);
        options.forEach(function (option, index) {
            var button = document.createElement("button");
            var letter = document.createElement("span");
            var text = document.createElement("span");

            button.className = "quiz-option";
            button.type = "button";
            button.dataset.correct = option.correct ? "true" : "false";

            letter.className = "quiz-option-letter";
            letter.textContent = "ABCD".charAt(index);
            text.textContent = option.text;

            button.appendChild(letter);
            button.appendChild(text);
            button.addEventListener("click", function () {
                answerQuiz(index, false);
            });

            dom.quizOptions.appendChild(button);
        });

        var startedAt = Date.now();
        renderQuizTimer(startedAt);
        quiz.timer = window.setInterval(function () {
            renderQuizTimer(startedAt);
            if (quiz.remaining <= 0) {
                answerQuiz(-1, true);
            }
        }, 100);

        openModal("quiz-modal");
    }

    function answerQuiz(index, timedOut) {
        if (!quiz.active || quiz.answered) {
            return;
        }

        quiz.answered = true;
        window.clearInterval(quiz.timer);
        quiz.timer = null;

        var buttons = $$(".quiz-option", dom.quizOptions);
        var correctIndex = -1;
        var i;

        for (i = 0; i < buttons.length; i++) {
            buttons[i].disabled = true;
            if (buttons[i].dataset.correct === "true") {
                correctIndex = i;
            }
        }

        var correct = !timedOut && index === correctIndex;

        if (index >= 0 && index < buttons.length) {
            buttons[index].classList.add(correct ? "is-correct" : "is-wrong");
        }
        if (!correct && correctIndex >= 0) {
            buttons[correctIndex].classList.add("is-correct");
        }

        dom.quizSkip.hidden = true;
        dom.quizFeedback.hidden = false;
        dom.quizFeedback.className = "quiz-feedback " + (correct ? "is-correct" : "is-wrong");
        dom.quizFeedback.textContent = correct
            ? "¡Correcto! " + quiz.item + " te da el poder."
            : (timedOut
                ? "Tiempo agotado. No obtienes el poder."
                : (index < 0
                    ? "Pregunta saltada. No obtienes el poder."
                    : "Respuesta incorrecta. No obtienes el poder."));

        quiz.finishTimer = window.setTimeout(function () {
            finishQuiz(correct);
        }, correct ? 900 : 1300);
    }

    function finishQuiz(correct) {
        if (!quiz.active) {
            return;
        }

        window.clearInterval(quiz.timer);
        window.clearTimeout(quiz.finishTimer);
        quiz.timer = null;
        quiz.finishTimer = null;
        quiz.active = false;
        quiz.answered = false;
        quiz.remaining = QUIZ_SECONDS;

        dom.quizOptions.innerHTML = "";
        dom.quizFeedback.hidden = true;
        closeModal();

        sendToGame("quiz-result", { correct: correct });
        sendToGame("pause", { paused: false });
        dom.stageStatus.textContent = correct
            ? "¡Poder conseguido! Sigue adelante."
            : "Sin poder. Sigue jugando.";
        focusGame();
    }

    function cancelQuiz() {
        if (!quiz.active) {
            return;
        }

        window.clearInterval(quiz.timer);
        window.clearTimeout(quiz.finishTimer);
        quiz.timer = null;
        quiz.finishTimer = null;
        quiz.active = false;
        quiz.answered = false;
        quiz.remaining = QUIZ_SECONDS;
        dom.quizOptions.innerHTML = "";
        dom.quizFeedback.hidden = true;
    }

    /* =====================================================
       Capa de estado del escenario
       ===================================================== */

    function showOverlay(eyebrow, title, text, actionLabel, action, note) {
        dom.overlay.hidden = false;
        dom.overlayEyebrow.textContent = eyebrow;
        dom.overlayTitle.textContent = title;
        dom.overlayText.textContent = text;
        dom.overlayNote.textContent = note || "";
        dom.overlayAction.textContent = actionLabel || "";
        dom.overlayAction.hidden = !action;
        dom.overlayAction.onclick = action || null;
    }

    function hideOverlay() {
        dom.overlay.hidden = true;
        dom.overlayAction.onclick = null;
    }

    function onGameState(name) {
        state.gameState = name || "";

        if (quiz.active || state.paused) {
            return;
        }

        if (name === "loading") {
            showOverlay("Preparando la aventura", "Cargando el mundo…", "Un momento mientras se cargan los recursos del juego.", "", null, "");
            dom.stageStatus.textContent = "Cargando juego…";
        } else if (name === "title") {
            showOverlay(
                "La aventura está lista",
                "Pulsa S para empezar",
                "El juego comienza en su pantalla de título. También puedes usar el botón de abajo.",
                "Empezar partida",
                startGame,
                state.topic + " · " + state.difficulty
            );
            dom.stageStatus.textContent = "Pulsa S en el juego o usa el botón «Empezar partida».";
        } else if (name === "map") {
            hideOverlay();
            dom.stageStatus.textContent = "Mapa: usa las flechas para moverte y S para entrar a un nivel.";
        } else if (name === "level") {
            hideOverlay();
            dom.stageStatus.textContent = "Partida: ← → mover · S saltar · A disparar con la flor.";
        } else if (name === "win") {
            hideOverlay();
            openResults(true);
        } else if (name === "lose") {
            hideOverlay();
            openResults(false);
        }
    }

    function startGame() {
        hideOverlay();
        sendToGame("start");
        dom.stageStatus.textContent = "Usa las flechas para moverte por el mapa.";
        window.setTimeout(focusGame, 120);
    }

    function renderPauseButton() {
        dom.btnPause.setAttribute("aria-label", state.paused ? "Reanudar juego" : "Pausar juego");
        dom.btnPause.title = state.paused ? "Reanudar juego" : "Pausar juego";
        dom.btnPause.innerHTML = state.paused
            ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10-6.5-10-6.5z"/></svg>'
            : '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
    }

    function renderMuteButton() {
        dom.btnMute.setAttribute("aria-label", state.muted ? "Activar sonido" : "Silenciar sonido");
        dom.btnMute.title = state.muted ? "Activar sonido" : "Silenciar sonido";
        dom.btnMute.innerHTML = state.muted
            ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="m16 9 5 6M21 9l-5 6"/></svg>'
            : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
    }

    function togglePause() {
        if (quiz.active || !state.running) {
            return;
        }

        state.paused = !state.paused;
        sendToGame("pause", { paused: state.paused });
        renderPauseButton();

        if (state.paused) {
            cancelQuiz();
            showOverlay(
                "Juego en pausa",
                "Todo está detenido",
                "El tiempo, los enemigos y la música están detenidos.",
                "Continuar",
                togglePause,
                "Puedes volver cuando quieras."
            );
            dom.stageStatus.textContent = "Juego en pausa.";
        } else {
            hideOverlay();
            onGameState(state.gameState);
            focusGame();
        }
    }

    function toggleMute() {
        if (!state.running) {
            return;
        }

        state.muted = !state.muted;
        sendToGame("mute", { muted: state.muted });
        renderMuteButton();
        updateTouchUi();
        showToast(state.muted ? "Sonido silenciado" : "Sonido activado");
    }

    /* =====================================================
       Montaje del juego
       ===================================================== */

    var GameHost = {
        mount: function (adapter) {
            this.unmount();
            dom.gameStage.classList.remove("has-game");

            try {
                gameCleanup = adapter.mount(dom.gameScreen) || null;
                dom.gameStage.classList.add("has-game");
            } catch (error) {
                console.error("No se pudo montar el juego:", error);
            }
        },

        unmount: function () {
            if (gameCleanup) {
                try {
                    gameCleanup();
                } catch (error) {
                    console.error("No se pudo desmontar el juego:", error);
                }
                gameCleanup = null;
            }
            gameFrame = null;
            dom.gameStage.classList.remove("has-game");
        }
    };

    /* Adaptador del juego de Mario incluido en el proyecto. */
    var MarioGame = {
        id: "mario",
        mount: function (container) {
            var iframe = document.createElement("iframe");

            iframe.className = "game-frame";
            iframe.src = "mario-play.html";
            iframe.title = "MarioQuiz — juego";
            iframe.setAttribute("allow", "autoplay; fullscreen");
            iframe.addEventListener("load", focusGame);

            container.appendChild(iframe);
            gameFrame = iframe;

            return function () {
                iframe.remove();
                if (gameFrame === iframe) {
                    gameFrame = null;
                }
            };
        }
    };

    gameAdapter = MarioGame;

    /* =====================================================
       Vistas
       ===================================================== */

    function resetRun() {
        state.lives = 3;
        state.coins = 0;
        state.power = "Pequeño";
        state.paused = false;
        state.muted = false;
        state.gameState = "loading";
        releaseAllKeys();
        setWorld(1);
        updateHud();
        renderPauseButton();
        renderMuteButton();
        updateTouchUi();
    }

    function enterPlay() {
        if (state.running) {
            return;
        }

        state.running = true;
        resultsOpen = false;
        dom.homeView.hidden = true;
        dom.playView.hidden = false;
        document.body.classList.add("is-playing");

        resetRun();
        showOverlay("Preparando la aventura", "Cargando el mundo…", "Un momento mientras se cargan los recursos del juego.", "", null, "");
        window.scrollTo(0, 0);

        GameHost.mount(gameAdapter);
    }

    function exitPlay() {
        if (!state.running) {
            return;
        }

        cancelQuiz();
        closeModal();
        closeGameMenu();
        releaseAllKeys();
        state.running = false;
        if (isFullscreen()) {
            toggleFullscreen();
        }
        GameHost.unmount();
        dom.playView.hidden = true;
        dom.homeView.hidden = false;
        document.body.classList.remove("is-playing");
        document.body.classList.remove("is-touch-mode");
        document.body.classList.remove("is-landscape-stage");
        hideOverlay();

        renderHomeRail(state.level);
        window.scrollTo(0, 0);
    }

    function retryGame() {
        closeModal();
        cancelQuiz();
        menuResume = false;
        closeGameMenu();
        resetRun();
        GameHost.unmount();
        showOverlay("Preparando la aventura", "Cargando el mundo…", "Un momento mientras se carga una partida nueva.", "", null, "");
        GameHost.mount(gameAdapter);
        window.setTimeout(focusGame, 300);
    }

    /* =====================================================
       Pantalla completa, menú del juego y controles táctiles
       ===================================================== */

    /* Los modales y el toast deben vivir dentro del elemento en pantalla
       completa para que el quiz siga siendo visible. */
    function placeOverlays(inStage) {
        if (inStage) {
            if (dom.modalRoot.parentElement !== dom.gameStage) {
                dom.gameStage.appendChild(dom.modalRoot);
            }
            if (dom.toast.parentElement !== dom.gameStage) {
                dom.gameStage.appendChild(dom.toast);
            }
        } else {
            if (dom.modalRoot.parentElement !== document.body) {
                document.body.appendChild(dom.modalRoot);
            }
            if (dom.toast.parentElement !== document.body) {
                document.body.appendChild(dom.toast);
            }
        }
    }

    function applyFullscreenState(active) {
        document.body.classList.toggle("is-fullscreen", active);
        placeOverlays(active);
        updateTouchUi();
        updateFullscreenLabel();
        if (window.requestAnimationFrame) {
            window.requestAnimationFrame(updateStageLayout);
        }

        if (active && window.matchMedia && window.matchMedia("(pointer: coarse)").matches &&
            window.matchMedia("(orientation: portrait)").matches) {
            showToast("Gira el móvil para jugar mejor (opcional)");
        }
    }

    function toggleFullscreen() {
        var element = dom.gameStage;
        var nativeFullscreen = document.fullscreenElement || document.webkitFullscreenElement;
        var exit;
        var request;
        var result;

        if (fakeFullscreen) {
            fakeFullscreen = false;
            applyFullscreenState(false);
            return;
        }

        if (nativeFullscreen) {
            exit = document.exitFullscreen || document.webkitExitFullscreen;
            if (exit) {
                try {
                    result = exit.call(document);
                    if (result && typeof result.catch === "function") {
                        result.catch(function () {});
                    }
                } catch (error) {
                    // El navegador ya salió de pantalla completa.
                }
            }
            return;
        }

        request = element.requestFullscreen || element.webkitRequestFullscreen;
        if (!request) {
            // iOS Safari no soporta la API: pantalla completa simulada.
            fakeFullscreen = true;
            applyFullscreenState(true);
            return;
        }

        try {
            result = request.call(element);
            if (result && typeof result.catch === "function") {
                result.catch(function () {
                    fakeFullscreen = true;
                    applyFullscreenState(true);
                });
            }
        } catch (error) {
            fakeFullscreen = true;
            applyFullscreenState(true);
        }
    }

    function syncFullscreenChange() {
        var active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        if (!active && fakeFullscreen) {
            fakeFullscreen = false;
        }
        applyFullscreenState(active || fakeFullscreen);
    }

    function updateFullscreenLabel() {
        var active = isFullscreen();
        dom.btnFullscreen.setAttribute("aria-label", active ? "Salir de pantalla completa" : "Pantalla completa");
        dom.btnFullscreen.title = active ? "Salir de pantalla completa" : "Pantalla completa";
    }

    function openGameMenu() {
        if (quiz.active || !state.running || !dom.gameMenu.hidden) {
            return;
        }

        menuResume = !state.paused;
        if (menuResume) {
            state.paused = true;
            sendToGame("pause", { paused: true });
            renderPauseButton();
        }

        releaseAllKeys();
        dom.gameMenu.hidden = false;
        updateTouchUi();
        window.setTimeout(function () {
            if (!dom.gameMenu.hidden) {
                dom.menuResume.focus();
            }
        }, 60);
    }

    function closeGameMenu() {
        if (dom.gameMenu.hidden) {
            return;
        }

        dom.gameMenu.hidden = true;
        if (menuResume) {
            menuResume = false;
            state.paused = false;
            sendToGame("pause", { paused: false });
            renderPauseButton();
            onGameState(state.gameState);
        }

        updateTouchUi();
        focusGame();
    }

    function bindTouchControls() {
        var joystick = dom.joystick;
        var knob = dom.joystickKnob;

        function moveKnob(event) {
            var rect = joystick.getBoundingClientRect();
            var dx = event.clientX - (rect.left + rect.width / 2);
            var dy = event.clientY - (rect.top + rect.height / 2);
            var distance = Math.sqrt(dx * dx + dy * dy);
            var radius = rect.width * .34;
            var scale = distance > radius ? radius / distance : 1;

            knob.style.transform = "translate(calc(-50% + " + (dx * scale) + "px), calc(-50% + " + (dy * scale) + "px))";

            if (distance < radius * .28) {
                setJoystickDirection(0);
            } else if (Math.abs(dx) > Math.abs(dy)) {
                setJoystickDirection(dx < 0 ? 37 : 39);
            } else {
                setJoystickDirection(dy < 0 ? 38 : 40);
            }
        }

        joystick.addEventListener("pointerdown", function (event) {
            if (!state.running || state.paused || quiz.active || !dom.gameMenu.hidden) {
                return;
            }
            activePointer = event.pointerId;
            joystick.classList.add("is-active");
            if (joystick.setPointerCapture) {
                try {
                    joystick.setPointerCapture(event.pointerId);
                } catch (error) {
                    // Sin captura, el movimiento sigue funcionando sobre el pulgar.
                }
            }
            moveKnob(event);
            vibrate(10);
            event.preventDefault();
        });

        joystick.addEventListener("pointermove", function (event) {
            if (activePointer !== event.pointerId) {
                return;
            }
            moveKnob(event);
            event.preventDefault();
        });

        function endJoystick(event) {
            if (activePointer !== event.pointerId) {
                return;
            }
            activePointer = null;
            joystick.classList.remove("is-active");
            knob.style.transform = "translate(-50%, -50%)";
            setJoystickDirection(0);
        }

        joystick.addEventListener("pointerup", endJoystick);
        joystick.addEventListener("pointercancel", endJoystick);
        joystick.addEventListener("lostpointercapture", endJoystick);

        $$("[data-touch-action]", dom.touchLayer).forEach(function (button) {
            var action = button.getAttribute("data-touch-action");
            var code = action === "jump" ? 83 : 65;
            var source = "btn-" + action;
            var held = false;

            button.addEventListener("pointerdown", function (event) {
                if (!state.running || state.paused || quiz.active || !dom.gameMenu.hidden) {
                    return;
                }
                held = true;
                button.classList.add("is-pressed");
                acquireKey(code, source);
                vibrate(12);

                // El disparo necesita un flanco de subida/bajada en el juego.
                if (action === "fire") {
                    window.clearTimeout(firePulseTimer);
                    firePulseTimer = window.setTimeout(function () {
                        firePulseTimer = null;
                        if (held) {
                            held = false;
                            button.classList.remove("is-pressed");
                            releaseKey(code, source);
                        }
                    }, 150);
                }
                event.preventDefault();
            });

            function release() {
                if (!held) {
                    return;
                }
                held = false;
                button.classList.remove("is-pressed");
                releaseKey(code, source);
            }

            button.addEventListener("pointerup", release);
            button.addEventListener("pointercancel", release);
            button.addEventListener("pointerleave", release);
            button.addEventListener("contextmenu", function (event) {
                event.preventDefault();
            });
        });
    }

    /* =====================================================
       Eventos
       ===================================================== */

    function bindEvents() {
        $$("[data-open-start]").forEach(function (button) {
            button.addEventListener("click", openStartModal);
        });

        $$("[data-open-how]").forEach(function (button) {
            button.addEventListener("click", function () {
                openModal("how-modal");
            });
        });

        dom.modalRoot.addEventListener("click", function (event) {
            if (quiz.active) {
                return;
            }
            if (event.target.closest("[data-close-modal]")) {
                closeModal();
            }
        });

        document.addEventListener("keydown", function (event) {
            if (quiz.active) {
                // El quiz no se puede cerrar con Escape; solo se mantiene
                // el foco dentro del diálogo mientras se responde.
                trapFocus(event);
                return;
            }
            if (event.key === "Escape") {
                if (!dom.gameMenu.hidden) {
                    closeGameMenu();
                    return;
                }
                if (!dom.modalRoot.hidden) {
                    closeModal();
                    return;
                }
                if (fakeFullscreen) {
                    toggleFullscreen();
                    return;
                }
            }
            trapFocus(event);
        });

        dom.setupForm.addEventListener("submit", function (event) {
            event.preventDefault();
            openStartModal();
        });

        dom.startForm.addEventListener("submit", function (event) {
            event.preventDefault();

            var name = dom.playerName.value.trim().replace(/\s+/g, " ");
            if (!name) {
                dom.nameError.hidden = false;
                dom.playerName.focus();
                return;
            }

            state.player = name.slice(0, 18);
            dom.nameError.hidden = true;
            saveSession();
            closeModal();
            enterPlay();
        });

        dom.playerName.addEventListener("input", function () {
            if (!dom.nameError.hidden) {
                dom.nameError.hidden = true;
            }
        });

        dom.btnExit.addEventListener("click", exitPlay);
        dom.btnPause.addEventListener("click", togglePause);
        dom.btnMute.addEventListener("click", toggleMute);
        dom.btnFullscreen.addEventListener("click", toggleFullscreen);
        dom.btnRetry.addEventListener("click", retryGame);
        dom.btnHome.addEventListener("click", function () {
            closeModal();
            exitPlay();
        });
        dom.quizSkip.addEventListener("click", function () {
            answerQuiz(-1, false);
        });

        dom.btnGameMenu.addEventListener("click", openGameMenu);
        dom.menuClose.addEventListener("click", closeGameMenu);
        dom.menuResume.addEventListener("click", closeGameMenu);
        dom.menuPause.addEventListener("click", function () {
            menuResume = false;
            closeGameMenu();
            showOverlay(
                "Juego en pausa",
                "Todo está detenido",
                "El tiempo, los enemigos y la música están detenidos.",
                "Continuar",
                togglePause,
                "Puedes volver cuando quieras."
            );
            updateTouchUi();
        });
        dom.menuSound.addEventListener("click", function () {
            toggleMute();
            updateTouchUi();
        });
        dom.menuFullscreen.addEventListener("click", function () {
            toggleFullscreen();
            updateTouchUi();
        });
        dom.menuTouch.addEventListener("click", function () {
            settings.touch = settings.touch === "auto" ? "on" : (settings.touch === "on" ? "off" : "auto");
            saveSettings();
            updateTouchUi();
            vibrate(10);
        });
        dom.menuVibration.addEventListener("click", function () {
            settings.vibration = !settings.vibration;
            saveSettings();
            updateTouchUi();
            if (settings.vibration) {
                vibrate(15);
            }
        });
        dom.menuRestart.addEventListener("click", function () {
            menuResume = false;
            closeGameMenu();
            retryGame();
        });
        dom.menuHelp.addEventListener("click", function () {
            menuResume = false;
            closeGameMenu();
            openModal("how-modal");
        });
        dom.menuExit.addEventListener("click", function () {
            menuResume = false;
            closeGameMenu();
            exitPlay();
        });

        bindTouchControls();

        document.addEventListener("fullscreenchange", syncFullscreenChange);
        document.addEventListener("webkitfullscreenchange", syncFullscreenChange);
        window.addEventListener("resize", function () {
            updateTouchUi();
            updateStageLayout();
        });
        window.addEventListener("orientationchange", function () {
            if (window.requestAnimationFrame) {
                window.requestAnimationFrame(updateStageLayout);
            }
            window.setTimeout(function () {
                updateTouchUi();
                updateStageLayout();
            }, 250);
        });

        window.addEventListener("message", function (event) {
            var data = event.data;

            if (!data || data.source !== "marioquiz" || !state.running) {
                return;
            }

            if (data.type === "ready") {
                dom.stageStatus.textContent = "Juego listo. Haz clic en el juego para tomar el control.";
            } else if (data.type === "state") {
                onGameState(data.state);
            } else if (data.type === "stats") {
                updateStats(data);
            } else if (data.type === "level-complete") {
                showToast("¡Nivel superado!");
            } else if (data.type === "quiz-request") {
                startQuiz(data.item);
            } else if (data.type === "win") {
                openResults(true);
            } else if (data.type === "lose") {
                openResults(false);
            }
        });
    }

    /* =====================================================
       API pública
       ===================================================== */

    window.Quest = {
        setLevel: setWorld,
        completeLevel: function () {
            setWorld(state.level + 1);
        },
        getConfig: function () {
            return {
                player: state.player,
                topic: state.topic,
                difficulty: state.difficulty,
                world: state.level,
                lives: state.lives,
                coins: state.coins
            };
        },
        useGame: function (adapter) {
            gameAdapter = adapter;
        },
        mountGame: function (adapter) {
            if (adapter) {
                gameAdapter = adapter;
            }
            GameHost.mount(gameAdapter);
        },
        unmountGame: function () {
            GameHost.unmount();
        },
        openStart: openStartModal,
        sendToGame: sendToGame,
        showQuiz: startQuiz,
        pauseGame: togglePause,
        toggleFullscreen: toggleFullscreen,
        refreshLayout: updateStageLayout,
        openGameMenu: openGameMenu,
        closeGameMenu: closeGameMenu,
        setTouchMode: function (value) {
            if (value === "on" || value === "off" || value === "auto") {
                settings.touch = value;
                saveSettings();
                updateTouchUi();
            }
        },
        getSettings: function () {
            return { touch: settings.touch, vibration: settings.vibration };
        }
    };

    /* =====================================================
       Inicio
       ===================================================== */

    function cacheDom() {
        dom.homeView = document.getElementById("home-view");
        dom.playView = document.getElementById("play-view");
        dom.setupForm = document.getElementById("setup-form");
        dom.topic = document.getElementById("topic");
        dom.homeRail = document.getElementById("home-level-rail");
        dom.modalRoot = document.getElementById("modal-root");
        dom.startForm = document.getElementById("start-form");
        dom.startSummary = document.getElementById("start-summary");
        dom.playerName = document.getElementById("player-name");
        dom.nameError = document.getElementById("name-error");
        dom.resultEyebrow = document.getElementById("result-eyebrow");
        dom.resultTitle = document.getElementById("result-title");
        dom.resultLevel = document.getElementById("result-level");
        dom.resultCoins = document.getElementById("result-coins");
        dom.resultPlayer = document.getElementById("result-player");
        dom.resultNote = document.getElementById("result-note");
        dom.hudProgress = document.getElementById("hud-progress");
        dom.hudLevel = document.getElementById("hud-level");
        dom.hudTopic = document.getElementById("hud-topic");
        dom.hudPlayer = document.getElementById("hud-player");
        dom.hudAvatar = document.getElementById("hud-avatar");
        dom.hudLives = document.getElementById("hud-lives");
        dom.hudCoins = document.getElementById("hud-coins");
        dom.hudPower = document.getElementById("hud-power");
        dom.gameStage = document.getElementById("game-stage");
        dom.gameScreen = document.getElementById("game-screen");
        dom.stageHud = document.getElementById("stage-hud");
        dom.stageHudWorld = document.getElementById("stage-hud-world");
        dom.stageHudLives = document.getElementById("stage-hud-lives");
        dom.stageHudCoins = document.getElementById("stage-hud-coins");
        dom.btnGameMenu = document.getElementById("btn-game-menu");
        dom.gameMenu = document.getElementById("game-menu");
        dom.menuResume = document.getElementById("menu-resume");
        dom.menuPause = document.getElementById("menu-pause");
        dom.menuSound = document.getElementById("menu-sound");
        dom.menuFullscreen = document.getElementById("menu-fullscreen");
        dom.menuTouch = document.getElementById("menu-touch");
        dom.menuVibration = document.getElementById("menu-vibration");
        dom.menuRestart = document.getElementById("menu-restart");
        dom.menuHelp = document.getElementById("menu-help");
        dom.menuExit = document.getElementById("menu-exit");
        dom.menuClose = document.getElementById("menu-close");
        dom.touchLayer = document.getElementById("touch-layer");
        dom.joystick = document.getElementById("joystick");
        dom.joystickKnob = document.getElementById("joystick-knob");
        dom.overlay = document.getElementById("stage-overlay");
        dom.overlayEyebrow = document.getElementById("overlay-eyebrow");
        dom.overlayTitle = document.getElementById("overlay-title");
        dom.overlayText = document.getElementById("overlay-text");
        dom.overlayAction = document.getElementById("overlay-action");
        dom.overlayNote = document.getElementById("overlay-note");
        dom.stageStatus = document.getElementById("stage-status");
        dom.btnExit = document.getElementById("btn-exit");
        dom.btnPause = document.getElementById("btn-pause");
        dom.btnMute = document.getElementById("btn-mute");
        dom.btnFullscreen = document.getElementById("btn-fullscreen");
        dom.btnRetry = document.getElementById("btn-retry");
        dom.btnHome = document.getElementById("btn-home");
        dom.quizBadge = document.getElementById("quiz-badge");
        dom.quizTitle = document.getElementById("quiz-title");
        dom.quizHint = document.getElementById("quiz-hint");
        dom.quizTimer = document.getElementById("quiz-timer");
        dom.quizTimebar = $(".quiz-timebar");
        dom.quizTimebarFill = document.getElementById("quiz-timebar-fill");
        dom.quizOptions = document.getElementById("quiz-options");
        dom.quizFeedback = document.getElementById("quiz-feedback");
        dom.quizSkip = document.getElementById("quiz-skip");
        dom.toast = document.getElementById("toast");
    }

    function init() {
        cacheDom();

        if (window.ResizeObserver && dom.gameStage) {
            var stageObserver = new window.ResizeObserver(updateStageLayout);
            stageObserver.observe(dom.gameStage);
            stageObserver.observe(document.documentElement);
        }

        loadSettings();
        restoreSession();
        buildHudProgress();
        setWorld(1);
        updateHud();
        renderPauseButton();
        renderMuteButton();
        updateTouchUi();
        bindEvents();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
