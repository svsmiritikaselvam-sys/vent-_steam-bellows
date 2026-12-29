(function (global) {
  "use strict";

  class SteamGame {
    constructor(config) {
      this.cfg = config;
      this.level = config.LEVELS[0];
      this.settings = { ...config.DEFAULT_SETTINGS };
      this.bestScore = this._loadBestScore();
      this.reset();
    }

    setLevel(level) {
      if (level) {
        this.level = level;
      }
    }

    setSettings(settings) {
      this.settings = { ...this.cfg.DEFAULT_SETTINGS, ...settings };
    }

    resetBestScore() {
      this.bestScore = 0;
      this._saveBestScore(0);
    }

    updateAmbient(dt) {
      this.gearAngle += dt * 0.65;
      this.bellowsPhase += dt * 1.8;
      this.ambientSteamTimer -= dt;
      if (this.ambientSteamTimer <= 0) {
        this.ambientSteamTimer = 0.24;
        this._spawnSteamPuff(450 + (Math.random() - 0.5) * 32, 145, 0.65);
      }
      this._updateParticles(dt);
    }

    reset() {
      const g = this.cfg.GAME;
      this.pressure = g.INITIAL_PRESSURE;
      this.integrity = g.INITIAL_INTEGRITY;
      this.score = 0;
      this.elapsed = 0;
      this.combo = 1;
      this.damageCooldown = 0;
      this.bellowsPhase = 0;
      this.gearAngle = 0;
      this.shakeTime = 0;
      this.shakeAmount = 0;
      this.particles = [];
      this.ambientSteamTimer = 0;
      this.surgeTimer = 5;
      this.surgeActive = 0;
      this.surgesSurvived = 0;
      this.maxCombo = 1;
      this.isGameOver = false;
      this.isVenting = false;
    }

    update(dt, input) {
      const g = this.cfg.GAME;
      this.elapsed += dt;
      this.gearAngle += dt * (0.6 + this.pressure * 0.015);
      this.isVenting = Boolean(input.isVenting);

      if (this.damageCooldown > 0) {
        this.damageCooldown = Math.max(0, this.damageCooldown - dt);
      }

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
      }

      // Periodic steam surge for dynamic tension
      const surgeFactor = this.settings.surgeMode === "intense" ? 0.72 : 1;
      this.surgeTimer -= dt;
      if (this.surgeTimer <= 0) {
        this.surgeActive = this.settings.surgeMode === "intense" ? 2.1 : 1.6;
        this.surgesSurvived += 1;
        const span = this.level.surgeIntervalMax - this.level.surgeIntervalMin;
        this.surgeTimer = (this.level.surgeIntervalMin + Math.random() * span) * surgeFactor;
      }
      if (this.surgeActive > 0) {
        this.surgeActive = Math.max(0, this.surgeActive - dt);
      }

      // Calculate pressure rise rate
      const difficulty = Math.min(1, this.elapsed / g.DIFFICULTY_RAMP_SECONDS);
      let riseRate = this.level.baseRise + difficulty * (this.level.maxRise - this.level.baseRise);
      if (this.surgeActive > 0) {
        riseRate += this.settings.surgeMode === "intense" ? 18 : 14;
      }

      // Apply venting force from bellows
      if (this.isVenting) {
        this.pressure -= this.level.ventForce * dt;
        this.bellowsPhase += dt * 14;
        this._spawnSteamBurst(2);
      } else {
        this.bellowsPhase += dt * 2.2;
      }

      this.pressure += riseRate * dt;

      // Ambient steam leaks
      this.ambientSteamTimer -= dt;
      if (this.ambientSteamTimer <= 0) {
        this.ambientSteamTimer = this.pressure > g.SAFE_MAX ? 0.05 : 0.16;
        this._spawnSteamPuff(450 + (Math.random() - 0.5) * 40, 145, 0.7);
      }

      // Clamp & evaluate damage
      if (this.pressure >= 100) {
        this.pressure = 88;
        this._takeDamage();
      } else if (this.pressure <= 0) {
        this.pressure = 12;
        this._takeDamage();
      }

      // Scoring in safe green zone
      const inSafeZone = this.pressure >= this.level.safeMin && this.pressure <= this.level.safeMax;
      if (inSafeZone) {
        this.combo = Math.min(4, this.combo + dt * 0.25);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.score += g.SCORE_PER_SECOND * this.combo * dt;
      } else {
        this.combo = Math.max(1, this.combo - dt * 0.7);
      }

      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
        this._saveBestScore(this.bestScore);
      }

      // Screen shake near red zone
      if (this.settings.screenShake && this.pressure > g.SHAKE_THRESHOLD) {
        this.shakeAmount = ((this.pressure - g.SHAKE_THRESHOLD) / (100 - g.SHAKE_THRESHOLD)) * 5;
        this.shakeTime = 0.08;
      }

      this._updateParticles(dt);
    }

    _takeDamage() {
      if (this.damageCooldown > 0) return;
      this.integrity -= 1;
      this.damageCooldown = this.cfg.GAME.DAMAGE_COOLDOWN;
      if (this.settings.screenShake) {
        this.shakeTime = 0.35;
        this.shakeAmount = 10;
      }
      this._spawnSteamBurst(18);
      if (this.integrity <= 0) {
        this.integrity = 0;
        this.isGameOver = true;
      }
    }

    _spawnSteamBurst(count) {
      for (let i = 0; i < count; i++) {
        this._spawnSteamPuff(255 + (Math.random() - 0.5) * 26, 200 + (Math.random() - 0.5) * 18, 1.2);
      }
    }

    _spawnSteamPuff(x, y, scale) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 55 - (this.isVenting ? 45 : 0),
        vy: -55 - Math.random() * 85,
        radius: (6 + Math.random() * 10) * scale,
        alpha: 0.65,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.6,
      });
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.radius += dt * 18;
        p.alpha = Math.max(0, 0.65 * (1 - p.life / p.maxLife));
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
        }
      }
    }

    render(ctx) {
      const { WIDTH, HEIGHT, COLORS, GAME } = this.cfg;
      ctx.save();

      if (this.shakeTime > 0) {
        const dx = (Math.random() - 0.5) * this.shakeAmount * 2;
        const dy = (Math.random() - 0.5) * this.shakeAmount * 2;
        ctx.translate(dx, dy);
      }

      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      bg.addColorStop(0, COLORS.bgTop);
      bg.addColorStop(1, COLORS.bgBottom);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Background pipes
      this._drawPipes(ctx);

      // Rotating brass gears
      this._drawGear(ctx, 130, 120, 48, 10, this.gearAngle, "#3b3025");
      this._drawGear(ctx, 760, 150, 56, 12, -this.gearAngle * 0.85, "#3b3025");

      // Floor plate
      ctx.fillStyle = "#261f1a";
      ctx.fillRect(0, 445, WIDTH, 95);
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 445);
      ctx.lineTo(WIDTH, 445);
      ctx.stroke();

      // Steam particles behind boiler lip
      this._drawParticles(ctx);

      // Main Boiler Tank
      this._drawBoiler(ctx, 450, 295);

      // Animated Bellows on left
      this._drawBellows(ctx, 215, 315);

      // Analog Pressure Gauge on right
      this._drawPressureGauge(ctx, 705, 290, 92);

      // Horizontal Pressure Bar HUD inside canvas
      this._drawPressureBar(ctx, 230, 478, 440, 24);

      // Surge warning indicator
      if (this.surgeActive > 0) {
        ctx.fillStyle = "rgba(217, 74, 56, 0.9)";
        ctx.font = "bold 16px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("STEAM SURGE!", WIDTH / 2, 54);
      }

      // Combo badge
      if (this.combo > 1.1) {
        ctx.fillStyle = COLORS.brassBright;
        ctx.font = "bold 18px Segoe UI, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`Combo x${this.combo.toFixed(1)}`, 32, 44);
      }

      // In-canvas state cue
      ctx.fillStyle =
        this.pressure >= GAME.SAFE_MIN && this.pressure <= GAME.SAFE_MAX
          ? COLORS.safe
          : this.pressure > GAME.SAFE_MAX
            ? COLORS.danger
            : COLORS.warn;
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const zoneLabel =
        this.pressure >= GAME.SAFE_MIN && this.pressure <= GAME.SAFE_MAX
          ? "OPTIMAL PRESSURE"
          : this.pressure > GAME.SAFE_MAX
            ? "OVERPRESSURE — VENT NOW"
            : "LOW PRESSURE — RELEASE VENT";
      ctx.fillText(zoneLabel, WIDTH / 2, 520);

      ctx.restore();
    }

    _drawPipes(ctx) {
      const { COLORS } = this.cfg;
      ctx.strokeStyle = COLORS.pipe;
      ctx.lineWidth = 26;
      ctx.lineCap = "round";

      ctx.beginPath();
      ctx.moveTo(0, 315);
      ctx.lineTo(360, 315);
      ctx.moveTo(540, 290);
      ctx.lineTo(705, 290);
      ctx.moveTo(450, 145);
      ctx.lineTo(450, 0);
      ctx.stroke();

      ctx.strokeStyle = COLORS.pipeHighlight;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 309);
      ctx.lineTo(360, 309);
      ctx.moveTo(540, 284);
      ctx.lineTo(705, 284);
      ctx.stroke();
    }

    _drawGear(ctx, cx, cy, radius, teeth, angle, color) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.strokeStyle = "#5c4a39";
      ctx.lineWidth = 2;

      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a1 = (i / teeth) * Math.PI * 2;
        const a2 = ((i + 0.35) / teeth) * Math.PI * 2;
        const a3 = ((i + 0.5) / teeth) * Math.PI * 2;
        const a4 = ((i + 0.85) / teeth) * Math.PI * 2;
        ctx.lineTo(Math.cos(a1) * radius, Math.sin(a1) * radius);
        ctx.lineTo(Math.cos(a2) * (radius + 12), Math.sin(a2) * (radius + 12));
        ctx.lineTo(Math.cos(a3) * (radius + 12), Math.sin(a3) * (radius + 12));
        ctx.lineTo(Math.cos(a4) * radius, Math.sin(a4) * radius);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#1b1612";
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawBoiler(ctx, cx, cy) {
      const { COLORS, GAME } = this.cfg;
      const w = 180;
      const h = 240;
      const x = cx - w / 2;
      const y = cy - h / 2;

      // Subtle glow when in red zone
      if (this.pressure > GAME.SAFE_MAX) {
        const pulse = 0.35 + Math.sin(this.elapsed * 12) * 0.2;
        ctx.shadowColor = `rgba(217, 74, 56, ${pulse})`;
        ctx.shadowBlur = 32;
      }

      const grad = ctx.createLinearGradient(x, y, x + w, y);
      grad.addColorStop(0, "#5e361f");
      grad.addColorStop(0.35, COLORS.copper);
      grad.addColorStop(0.75, "#7b4628");
      grad.addColorStop(1, "#3e2213");

      ctx.fillStyle = grad;
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 36);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Brass bands
      ctx.fillStyle = COLORS.brassDark;
      ctx.fillRect(x + 4, y + 48, w - 8, 12);
      ctx.fillRect(x + 4, y + h - 60, w - 8, 12);

      // Sight glass
      const glassX = cx - 22;
      const glassY = y + 76;
      const glassW = 44;
      const glassH = 92;
      ctx.fillStyle = "#191512";
      ctx.strokeStyle = COLORS.brassBright;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(glassX, glassY, glassW, glassH, 10);
      ctx.fill();
      ctx.stroke();

      // Pressure liquid/steam fill inside sight glass
      const fillRatio = Math.max(0, Math.min(1, this.pressure / 100));
      const fillH = (glassH - 8) * fillRatio;
      ctx.fillStyle =
        this.pressure >= GAME.SAFE_MIN && this.pressure <= GAME.SAFE_MAX
          ? COLORS.safe
          : this.pressure > GAME.SAFE_MAX
            ? COLORS.danger
            : COLORS.warn;
      ctx.fillRect(glassX + 4, glassY + glassH - 4 - fillH, glassW - 8, fillH);

      // Damage flash overlay
      if (this.damageCooldown > 0.9) {
        ctx.fillStyle = "rgba(217, 74, 56, 0.35)";
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 36);
        ctx.fill();
      }
    }

    _drawBellows(ctx, cx, cy) {
      const { COLORS } = this.cfg;
      const squeeze = this.isVenting ? Math.sin(this.bellowsPhase) * 14 + 18 : Math.sin(this.bellowsPhase) * 3;
      const w = 130 - squeeze;
      const h = 110 + squeeze * 0.45;
      const x = cx - w / 2;
      const y = cy - h / 2;

      // Accordion pleats
      ctx.fillStyle = "#6e472b";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 2;
      const pleats = 4;
      for (let i = 0; i < pleats; i++) {
        const px = x + (i / pleats) * w;
        const pw = w / pleats - 4;
        ctx.beginPath();
        ctx.roundRect(px, y + 6, pw, h - 12, 6);
        ctx.fill();
        ctx.stroke();
      }

      // End nozzle plate
      ctx.fillStyle = this.isVenting ? COLORS.brassBright : COLORS.brassDark;
      ctx.fillRect(x - 14, y, 16, h);
      ctx.fillRect(x + w - 4, y + 12, 16, h - 24);

      ctx.fillStyle = COLORS.muted;
      ctx.font = "12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(this.isVenting ? "VENTING" : "BELLOWS", cx, cy + h / 2 + 26);
    }

    _drawPressureGauge(ctx, cx, cy, r) {
      const { COLORS, GAME } = this.cfg;
      // Outer brass bezel
      ctx.fillStyle = "#1d1814";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Colored zone arcs
      const startAngle = Math.PI * 0.75;
      const endAngle = Math.PI * 2.25;
      const sweep = endAngle - startAngle;
      const drawArc = (fromPct, toPct, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 18, startAngle + (fromPct / 100) * sweep, startAngle + (toPct / 100) * sweep);
        ctx.stroke();
      };

      drawArc(0, GAME.SAFE_MIN, COLORS.warn);
      drawArc(GAME.SAFE_MIN, GAME.SAFE_MAX, COLORS.safe);
      drawArc(GAME.SAFE_MAX, 100, COLORS.danger);

      // Needle
      const needleAngle = startAngle + (this.pressure / 100) * sweep;
      ctx.strokeStyle = COLORS.text;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(needleAngle) * (r - 22), cy + Math.sin(needleAngle) * (r - 22));
      ctx.stroke();

      // Center cap
      ctx.fillStyle = COLORS.brassBright;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();

      // Digital readout
      ctx.fillStyle = COLORS.text;
      ctx.font = "bold 16px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(this.pressure)} PSI`, cx, cy + 44);
    }

    _drawPressureBar(ctx, x, y, w, h) {
      const { COLORS, GAME } = this.cfg;
      ctx.fillStyle = "#181410";
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();

      // Safe zone band
      const safeX = x + (GAME.SAFE_MIN / 100) * w;
      const safeW = ((GAME.SAFE_MAX - GAME.SAFE_MIN) / 100) * w;
      ctx.fillStyle = "rgba(78, 184, 108, 0.25)";
      ctx.fillRect(safeX, y + 2, safeW, h - 4);

      // Marker
      const markerX = x + (Math.max(0, Math.min(100, this.pressure)) / 100) * w;
      ctx.fillStyle = COLORS.brassBright;
      ctx.fillRect(markerX - 4, y - 4, 8, h + 8);
    }

    _drawParticles(ctx) {
      for (const p of this.particles) {
        ctx.fillStyle = `rgba(235, 240, 245, ${p.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _loadBestScore() {
      try {
        const val = Number(localStorage.getItem(this.cfg.STORAGE_KEY));
        return Number.isFinite(val) && val > 0 ? val : 0;
      } catch {
        return 0;
      }
    }

    _saveBestScore(score) {
      try {
        localStorage.setItem(this.cfg.STORAGE_KEY, String(score));
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }
  }

  global.VSBGame = SteamGame;
})(window);
