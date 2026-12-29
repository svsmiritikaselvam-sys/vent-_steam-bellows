(function (global) {
  "use strict";

  const STATE = {
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    GAME_OVER: "GAME_OVER",
  };

  class GameEngine {
    constructor() {
      this.cfg = global.VSBConfig;
      this.canvas = document.getElementById("gameCanvas");
      this.ctx = this.canvas.getContext("2d");

      this.input = new global.VSBInput(this.canvas);
      this.game = new global.VSBGame(this.cfg);

      this.state = STATE.MENU;
      this.lastTimestamp = 0;
      this.rafId = null;

      this.ui = {
        score: document.getElementById("hud-score"),
        best: document.getElementById("hud-best"),
        integrity: document.getElementById("hud-integrity"),
        finalScore: document.getElementById("final-score"),
        finalBest: document.getElementById("final-best"),
        menu: document.getElementById("overlay-menu"),
        pause: document.getElementById("overlay-pause"),
        gameOver: document.getElementById("overlay-gameover"),
        btnStart: document.getElementById("btn-start"),
        btnResume: document.getElementById("btn-resume"),
        btnRestart: document.getElementById("btn-restart"),
        btnRestartPause: document.getElementById("btn-restart-pause"),
        btnPauseToggle: document.getElementById("btn-pause-toggle"),
      };

      this._loop = this._loop.bind(this);
    }

    init() {
      this.input.attach();
      this.input.onPauseToggle = () => this.togglePause();
      this.input.onRestart = () => {
        if (this.state === STATE.PLAYING || this.state === STATE.PAUSED || this.state === STATE.GAME_OVER) {
          this.start();
        }
      };

      this.ui.btnStart.addEventListener("click", () => this.start());
      this.ui.btnResume.addEventListener("click", () => this.togglePause());
      this.ui.btnRestart.addEventListener("click", () => this.start());
      this.ui.btnRestartPause.addEventListener("click", () => this.start());
      this.ui.btnPauseToggle.addEventListener("click", () => this.togglePause());

      this._syncHUD();
      this._syncOverlays();
      this.game.render(this.ctx);

      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this._loop);
    }

    start() {
      this.game.reset();
      this.input.reset();
      this.state = STATE.PLAYING;
      this.lastTimestamp = performance.now();
      this._syncHUD();
      this._syncOverlays();
    }

    togglePause() {
      if (this.state === STATE.PLAYING) {
        this.state = STATE.PAUSED;
        this.input.reset();
      } else if (this.state === STATE.PAUSED) {
        this.state = STATE.PLAYING;
        this.lastTimestamp = performance.now();
      }
      this._syncOverlays();
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(this.cfg.MAX_DT, Math.max(0, rawDt));

      if (this.state === STATE.PLAYING) {
        this.game.update(dt, this.input);
        if (this.game.isGameOver) {
          this.state = STATE.GAME_OVER;
          this.input.reset();
          this.ui.finalScore.textContent = String(Math.floor(this.game.score));
          this.ui.finalBest.textContent = String(this.game.bestScore);
          this._syncOverlays();
        }
        this._syncHUD();
      }

      this.game.render(this.ctx);
      this.rafId = requestAnimationFrame(this._loop);
    }

    _syncHUD() {
      this.ui.score.textContent = String(Math.floor(this.game.score));
      this.ui.best.textContent = String(this.game.bestScore);
      this.ui.integrity.textContent = `${this.game.integrity}/${this.cfg.GAME.INITIAL_INTEGRITY}`;
    }

    _syncOverlays() {
      this.ui.menu.classList.toggle("hidden", this.state !== STATE.MENU);
      this.ui.pause.classList.toggle("hidden", this.state !== STATE.PAUSED);
      this.ui.gameOver.classList.toggle("hidden", this.state !== STATE.GAME_OVER);
      this.ui.btnPauseToggle.textContent = this.state === STATE.PAUSED ? "Resume" : "Pause";
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const engine = new GameEngine();
    engine.init();
  });
})(window);
