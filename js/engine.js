(function (global) {
  "use strict";

  const STATE = {
    MENU: "MENU",
    DASHBOARD: "DASHBOARD",
    LEVELS: "LEVELS",
    INSTRUCTIONS: "INSTRUCTIONS",
    SETTINGS: "SETTINGS",
    EXIT: "EXIT",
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

      this.selectedLevelId = this.cfg.LEVELS[0].id;
      this.settings = this._loadSettings();
      this.stats = this._loadStats();
      this.game.setSettings(this.settings);
      this.game.setLevel(this._getSelectedLevel());

      this.state = STATE.MENU;
      this.lastTimestamp = 0;
      this.rafId = null;

      this.ui = {
        level: document.getElementById("hud-level"),
        score: document.getElementById("hud-score"),
        best: document.getElementById("hud-best"),
        integrity: document.getElementById("hud-integrity"),
        finalScore: document.getElementById("final-score"),
        finalBest: document.getElementById("final-best"),
        menuSelectedLevel: document.getElementById("menu-selected-level"),
        levelGrid: document.getElementById("level-grid"),

        menu: document.getElementById("overlay-menu"),
        dashboard: document.getElementById("overlay-dashboard"),
        levels: document.getElementById("overlay-levels"),
        instructions: document.getElementById("overlay-instructions"),
        settings: document.getElementById("overlay-settings"),
        exit: document.getElementById("overlay-exit"),
        pause: document.getElementById("overlay-pause"),
        gameOver: document.getElementById("overlay-gameover"),

        btnPlay: document.getElementById("btn-play"),
        btnDashboard: document.getElementById("btn-dashboard"),
        btnLevels: document.getElementById("btn-levels"),
        btnInstructions: document.getElementById("btn-instructions"),
        btnSettings: document.getElementById("btn-settings"),
        btnExit: document.getElementById("btn-exit"),
        btnDashboardBack: document.getElementById("btn-dashboard-back"),
        btnLevelsBack: document.getElementById("btn-levels-back"),
        btnLevelsPlay: document.getElementById("btn-levels-play"),
        btnInstructionsBack: document.getElementById("btn-instructions-back"),
        btnSettingsBack: document.getElementById("btn-settings-back"),
        btnResetBest: document.getElementById("btn-reset-best"),
        btnExitReturn: document.getElementById("btn-exit-return"),

        btnResume: document.getElementById("btn-resume"),
        btnRestart: document.getElementById("btn-restart"),
        btnRestartPause: document.getElementById("btn-restart-pause"),
        btnMenuPause: document.getElementById("btn-menu-pause"),
        btnMenuGameOver: document.getElementById("btn-menu-gameover"),
        btnPauseToggle: document.getElementById("btn-pause-toggle"),

        settingSound: document.getElementById("setting-sound"),
        settingShake: document.getElementById("setting-shake"),
        settingSurge: document.getElementById("setting-surge"),

        dashRank: document.getElementById("dash-rank"),
        dashProgressPct: document.getElementById("dash-progress-pct"),
        dashProgressBar: document.getElementById("dash-progress-bar"),
        dashLevelGrid: document.getElementById("dash-level-grid"),
        dashAchCount: document.getElementById("dash-ach-count"),
        dashAchGrid: document.getElementById("dash-ach-grid"),
        statShifts: document.getElementById("stat-shifts"),
        statBest: document.getElementById("stat-best"),
        statTotalScore: document.getElementById("stat-total-score"),
        statPlaytime: document.getElementById("stat-playtime"),
        statSurges: document.getElementById("stat-surges"),
        statCombo: document.getElementById("stat-combo"),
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

      this._renderLevelCards();
      this._renderDashboard();
      this._syncSettingsUI();
      this._bindEvents();
      this._syncHUD();
      this._syncOverlays();

      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this._loop);
    }

    _bindEvents() {
      this.ui.btnPlay.addEventListener("click", () => this.start());
      this.ui.btnDashboard.addEventListener("click", () => {
        this._renderDashboard();
        this._setState(STATE.DASHBOARD);
      });
      this.ui.btnLevels.addEventListener("click", () => this._setState(STATE.LEVELS));
      this.ui.btnInstructions.addEventListener("click", () => this._setState(STATE.INSTRUCTIONS));
      this.ui.btnSettings.addEventListener("click", () => this._setState(STATE.SETTINGS));
      this.ui.btnExit.addEventListener("click", () => this._setState(STATE.EXIT));

      this.ui.btnDashboardBack.addEventListener("click", () => this._setState(STATE.MENU));
      this.ui.btnLevelsBack.addEventListener("click", () => this._setState(STATE.MENU));
      this.ui.btnLevelsPlay.addEventListener("click", () => this.start());
      this.ui.btnInstructionsBack.addEventListener("click", () => this._setState(STATE.MENU));
      this.ui.btnExitReturn.addEventListener("click", () => this._setState(STATE.MENU));

      this.ui.btnSettingsBack.addEventListener("click", () => {
        this._saveSettingsFromUI();
        this._setState(STATE.MENU);
      });

      this.ui.btnResetBest.addEventListener("click", () => {
        this.game.resetBestScore();
        this.stats = this._createEmptyStats();
        this._saveStats();
        this._renderDashboard();
        this._syncHUD();
      });

      this.ui.btnResume.addEventListener("click", () => this.togglePause());
      this.ui.btnRestart.addEventListener("click", () => this.start());
      this.ui.btnRestartPause.addEventListener("click", () => this.start());
      this.ui.btnMenuPause.addEventListener("click", () => this._setState(STATE.MENU));
      this.ui.btnMenuGameOver.addEventListener("click", () => this._setState(STATE.MENU));
      this.ui.btnPauseToggle.addEventListener("click", () => this.togglePause());
    }

    _renderLevelCards() {
      this.ui.levelGrid.innerHTML = "";
      for (const level of this.cfg.LEVELS) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "level-card" + (level.id === this.selectedLevelId ? " selected" : "");
        card.innerHTML = `
          <div class="level-card-header">
            <span>Level ${level.id}</span>
            <span>${level.tag}</span>
          </div>
          <div class="level-card-title">${level.name}</div>
          <div class="level-card-desc">${level.description}</div>
        `;
        card.addEventListener("click", () => {
          this.selectedLevelId = level.id;
          this.game.setLevel(level);
          this._renderLevelCards();
          this._syncHUD();
        });
        this.ui.levelGrid.appendChild(card);
      }

      const active = this._getSelectedLevel();
      this.ui.menuSelectedLevel.textContent = `Level ${active.id} · ${active.name}`;
    }

    _renderDashboard() {
      const s = this.stats;
      const achList = this.cfg.ACHIEVEMENTS;
      const unlockedCount = s.achievements.length;
      const playedLevels = this.cfg.LEVELS.filter((l) => (s.levels[l.id]?.plays || 0) > 0).length;
      const masteryPct = Math.round(((unlockedCount + playedLevels) / (achList.length + this.cfg.LEVELS.length)) * 100);

      let rank = "Apprentice";
      if (masteryPct >= 85) rank = "Chief Boiler Master";
      else if (masteryPct >= 55) rank = "Senior Engineer";
      else if (masteryPct >= 25) rank = "Steam Stoker";

      this.ui.dashRank.textContent = rank;
      this.ui.dashProgressPct.textContent = `${masteryPct}%`;
      this.ui.dashProgressBar.style.width = `${masteryPct}%`;

      this.ui.statShifts.textContent = String(s.shiftsPlayed);
      this.ui.statBest.textContent = String(Math.max(s.bestScore, this.game.bestScore));
      this.ui.statTotalScore.textContent = String(Math.floor(s.totalScore));
      this.ui.statPlaytime.textContent = this._formatDuration(s.totalPlayTime);
      this.ui.statSurges.textContent = String(s.totalSurges);
      this.ui.statCombo.textContent = `x${s.maxCombo.toFixed(1)}`;

      this.ui.dashLevelGrid.innerHTML = "";
      for (const lvl of this.cfg.LEVELS) {
        const ls = s.levels[lvl.id] || { plays: 0, bestScore: 0 };
        const pct = Math.min(100, Math.round((ls.bestScore / lvl.targetScore) * 100));
        const card = document.createElement("div");
        card.className = "dash-level-card";
        card.innerHTML = `
          <div class="dash-level-top"><span>Level ${lvl.id}</span><span>${lvl.tag}</span></div>
          <div class="dash-level-name">${lvl.name}</div>
          <div class="dash-level-meta"><span>Best: ${ls.bestScore}</span><span>Target: ${lvl.targetScore}</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="dash-level-meta"><span>Shifts: ${ls.plays}</span><span>${pct}%</span></div>
        `;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn small primary";
        btn.textContent = "Play";
        btn.addEventListener("click", () => {
          this.selectedLevelId = lvl.id;
          this._renderLevelCards();
          this.start();
        });
        card.appendChild(btn);
        this.ui.dashLevelGrid.appendChild(card);
      }

      this.ui.dashAchCount.textContent = `${unlockedCount}/${achList.length}`;
      this.ui.dashAchGrid.innerHTML = "";
      for (const ach of achList) {
        const unlocked = s.achievements.includes(ach.id);
        const card = document.createElement("div");
        card.className = "ach-card" + (unlocked ? " unlocked" : "");
        card.innerHTML = `
          <div class="ach-title">${unlocked ? "&#10003; " : ""}${ach.title}</div>
          <div class="ach-desc">${ach.desc}</div>
        `;
        this.ui.dashAchGrid.appendChild(card);
      }
    }

    _recordShiftComplete() {
      const score = Math.floor(this.game.score);
      const lvlId = this.game.level.id;
      const s = this.stats;

      s.shiftsPlayed += 1;
      s.totalScore += score;
      s.bestScore = Math.max(s.bestScore, score, this.game.bestScore);
      s.totalPlayTime += this.game.elapsed;
      s.totalSurges += this.game.surgesSurvived;
      s.maxCombo = Math.max(s.maxCombo, this.game.maxCombo);

      if (!s.levels[lvlId]) {
        s.levels[lvlId] = { plays: 0, bestScore: 0 };
      }
      s.levels[lvlId].plays += 1;
      s.levels[lvlId].bestScore = Math.max(s.levels[lvlId].bestScore, score);

      const unlock = (id) => {
        if (!s.achievements.includes(id)) {
          s.achievements.push(id);
        }
      };

      if (s.shiftsPlayed >= 1) unlock("first_shift");
      if (this.game.maxCombo >= 2.5) unlock("steady_hand");
      if (score >= 100) unlock("century_club");
      if (score >= 300) unlock("high_roller");
      if (this.game.surgesSurvived >= 3) unlock("surge_survivor");
      if (this.cfg.LEVELS.every((l) => (s.levels[l.id]?.plays || 0) > 0)) unlock("boiler_master");

      this._saveStats();
    }

    _formatDuration(seconds) {
      const total = Math.floor(seconds || 0);
      const m = Math.floor(total / 60);
      const sec = total % 60;
      return `${m}:${String(sec).padStart(2, "0")}`;
    }

    _getSelectedLevel() {
      return this.cfg.LEVELS.find((lvl) => lvl.id === this.selectedLevelId) || this.cfg.LEVELS[0];
    }

    _setState(nextState) {
      this.state = nextState;
      this.input.reset();
      this._syncOverlays();
      this._syncHUD();
    }

    start() {
      this.game.setLevel(this._getSelectedLevel());
      this.game.setSettings(this.settings);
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
          this._recordShiftComplete();
          this.state = STATE.GAME_OVER;
          this.input.reset();
          this.ui.finalScore.textContent = String(Math.floor(this.game.score));
          this.ui.finalBest.textContent = String(this.game.bestScore);
          this._syncOverlays();
        }
        this._syncHUD();
      } else if (this.state !== STATE.PAUSED) {
        this.game.updateAmbient(dt);
      }

      this.game.render(this.ctx);
      this.rafId = requestAnimationFrame(this._loop);
    }

    _syncHUD() {
      const active = this._getSelectedLevel();
      this.ui.level.textContent = String(active.id);
      this.ui.score.textContent = String(Math.floor(this.game.score));
      this.ui.best.textContent = String(this.game.bestScore);
      this.ui.integrity.textContent = `${this.game.integrity}/${this.cfg.GAME.INITIAL_INTEGRITY}`;
    }

    _syncOverlays() {
      this.ui.menu.classList.toggle("hidden", this.state !== STATE.MENU);
      this.ui.dashboard.classList.toggle("hidden", this.state !== STATE.DASHBOARD);
      this.ui.levels.classList.toggle("hidden", this.state !== STATE.LEVELS);
      this.ui.instructions.classList.toggle("hidden", this.state !== STATE.INSTRUCTIONS);
      this.ui.settings.classList.toggle("hidden", this.state !== STATE.SETTINGS);
      this.ui.exit.classList.toggle("hidden", this.state !== STATE.EXIT);
      this.ui.pause.classList.toggle("hidden", this.state !== STATE.PAUSED);
      this.ui.gameOver.classList.toggle("hidden", this.state !== STATE.GAME_OVER);
      this.ui.btnPauseToggle.textContent = this.state === STATE.PAUSED ? "Resume" : "Pause";
      this.ui.btnPauseToggle.disabled = this.state !== STATE.PLAYING && this.state !== STATE.PAUSED;
    }

    _syncSettingsUI() {
      this.ui.settingSound.checked = Boolean(this.settings.soundEnabled);
      this.ui.settingShake.checked = Boolean(this.settings.screenShake);
      this.ui.settingSurge.value = this.settings.surgeMode;
    }

    _saveSettingsFromUI() {
      this.settings = {
        soundEnabled: this.ui.settingSound.checked,
        screenShake: this.ui.settingShake.checked,
        surgeMode: this.ui.settingSurge.value,
      };
      this.game.setSettings(this.settings);
      try {
        localStorage.setItem(this.cfg.SETTINGS_KEY, JSON.stringify(this.settings));
      } catch {
        // Ignore storage errors
      }
    }

    _loadSettings() {
      try {
        const raw = localStorage.getItem(this.cfg.SETTINGS_KEY);
        if (!raw) return { ...this.cfg.DEFAULT_SETTINGS };
        return { ...this.cfg.DEFAULT_SETTINGS, ...JSON.parse(raw) };
      } catch {
        return { ...this.cfg.DEFAULT_SETTINGS };
      }
    }

    _createEmptyStats() {
      return {
        shiftsPlayed: 0,
        bestScore: 0,
        totalScore: 0,
        totalPlayTime: 0,
        totalSurges: 0,
        maxCombo: 1,
        levels: {},
        achievements: [],
      };
    }

    _loadStats() {
      try {
        const raw = localStorage.getItem(this.cfg.STATS_KEY);
        if (!raw) return this._createEmptyStats();
        return { ...this._createEmptyStats(), ...JSON.parse(raw) };
      } catch {
        return this._createEmptyStats();
      }
    }

    _saveStats() {
      try {
        localStorage.setItem(this.cfg.STATS_KEY, JSON.stringify(this.stats));
      } catch {
        // Ignore storage errors
      }
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const engine = new GameEngine();
    engine.init();
  });
})(window);
