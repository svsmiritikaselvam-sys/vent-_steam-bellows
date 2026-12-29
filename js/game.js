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
      this.elapsed += dt;
      this.gearAngle += dt * 0.65;
      this.bellowsPhase += dt * 1.8;
      this._updateEmbers(dt);
      this._updateGeysers(dt);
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
      this.temperature = 480;
      this.integrity = g.INITIAL_INTEGRITY;
      this.score = 0;
      this.elapsed = 0;
      this.combo = 1;
      this.damageCooldown = 0;
      this.bellowsPhase = 0;
      this.airBladder = 100;
      this.batteryA = 100;
      this.batteryB = 100;
      this.bellowsNearPlayer = false;
      this.gearAngle = 0;
      this.shakeTime = 0;
      this.shakeAmount = 0;
      this.particles = [];
      this.embers = this._createEmbers(28);
      this.geyserTimers = [1.8, 4.2];
      this.ambientSteamTimer = 0;
      this.surgeTimer = 5;
      this.surgeActive = 0;
      this.surgesSurvived = 0;
      this.maxCombo = 1;
      this.isGameOver = false;
      this.isVenting = false;
      this.tutorial = {
        step: 0, // 0: move, 1: bellows, 2: temp, 3: dash, 4: done
        tempHold: 0,
      };

      // Platform colliders (AABB: x, y, w, h)
      this.platforms = [
        { x: 0, y: 445, w: this.cfg.WIDTH, h: 95 }, // Main catwalk floor
        { x: 35, y: 385, w: 120, h: 16 }, // Left geyser rock ledge
        { x: 745, y: 385, w: 120, h: 16 }, // Right geyser rock ledge
        { x: 245, y: 365, w: 96, h: 14 }, // Bellows step platform
      ];

      // Player character (Steam Engineer)
      this.player = {
        x: 310,
        y: 390,
        w: 30,
        h: 54,
        vx: 0,
        vy: 0,
        speed: 250,
        accel: 1800,
        friction: 1600,
        jumpForce: 490,
        gravity: 1280,
        grounded: false,
        facing: 1,
        animPhase: 0,
        dashTime: 0,
        dashCooldown: 0,
        dashTrail: [],
      };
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

      // Proximity bonus when the Steam Engineer operates near the bellows
      const px = this.player.x + this.player.w / 2;
      this.bellowsNearPlayer = px >= 150 && px <= 330;
      const engineerBoost = this.bellowsNearPlayer ? 1.18 : 1.0;

      // Apply venting force using compression air bladder + Battery A
      if (this.isVenting && this.airBladder > 4 && this.batteryA > 2) {
        const bladderFactor = 0.45 + 0.55 * (this.airBladder / 100);
        this.pressure -= this.level.ventForce * engineerBoost * bladderFactor * dt;
        this.airBladder = Math.max(0, this.airBladder - 36 * dt);
        this.batteryA = Math.max(0, this.batteryA - 22 * dt);
        this.bellowsPhase += dt * 15;
        this._spawnSteamBurst(this.bellowsNearPlayer ? 3 : 2);
      } else {
        this.airBladder = Math.min(100, this.airBladder + 48 * dt);
        this.batteryA = Math.min(100, this.batteryA + 18 * dt);
        this.bellowsPhase += dt * 2.2;
      }

      // Battery B: automatic furnace stabilizer / cooling assist
      const auxCooling = this.temperature > this.level.tempMax && this.batteryB > 2 ? 32 : 0;
      if (auxCooling > 0) {
        this.batteryB = Math.max(0, this.batteryB - 16 * dt);
      } else {
        this.batteryB = Math.min(100, this.batteryB + 12 * dt);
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

      // Linked furnace temperature dynamics
      const heatFromPressure = (this.pressure - 40) * 0.95;
      const surgeHeat = this.surgeActive > 0 ? 42 : 0;
      const coolingFromVent = this.isVenting && this.airBladder > 4 ? 75 : 0;
      this.temperature += (heatFromPressure + surgeHeat - coolingFromVent - auxCooling + 18) * dt;
      this.temperature = Math.max(100, Math.min(1000, this.temperature));

      if (this.temperature >= 980) {
        this.temperature = 860;
        this._takeDamage();
      } else if (this.temperature <= 120) {
        this.temperature = 240;
        this._takeDamage();
      }

      // Scoring in safe green zone (bonus when linked furnace temp is also in safe target)
      const inSafeZone = this.pressure >= this.level.safeMin && this.pressure <= this.level.safeMax;
      const inSafeTemp = this.temperature >= this.level.tempMin && this.temperature <= this.level.tempMax;
      if (inSafeZone) {
        this.combo = Math.min(4, this.combo + dt * 0.25);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        const synergy = inSafeTemp ? 1.25 : 1.0;
        this.score += g.SCORE_PER_SECOND * this.combo * synergy * dt;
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

      this._updatePlayer(dt, input);
      this._updateTutorial(dt);
      this._updateEmbers(dt);
      this._updateGeysers(dt);
      this._updateParticles(dt);
    }

    _updatePlayer(dt, input) {
      const p = this.player;
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);

      // High-speed dash trigger (consumes BAT-A energy + cooldown)
      if (input.dash && p.dashCooldown <= 0 && p.dashTime <= 0 && this.batteryA >= 18) {
        const dashDir = moveDir !== 0 ? moveDir : p.facing;
        p.facing = dashDir;
        p.vx = dashDir * 680;
        p.vy = 0;
        p.dashTime = 0.18;
        p.dashCooldown = 0.85;
        this.batteryA = Math.max(0, this.batteryA - 18);
        this._spawnSteamPuff(p.x + p.w / 2, p.y + p.h * 0.6, 0.9);
      }

      if (p.dashTime > 0) {
        p.dashTime = Math.max(0, p.dashTime - dt);
        p.dashTrail.push({ x: p.x, y: p.y, alpha: 0.55 });
      } else {
        if (moveDir !== 0) {
          p.vx += moveDir * p.accel * dt;
          p.vx = Math.max(-p.speed, Math.min(p.speed, p.vx));
          p.facing = moveDir;
        } else {
          const decel = p.friction * dt;
          if (Math.abs(p.vx) <= decel) p.vx = 0;
          else p.vx -= Math.sign(p.vx) * decel;
        }

        if (input.jump && p.grounded) {
          p.vy = -p.jumpForce;
          p.grounded = false;
        }

        p.vy += p.gravity * dt;
      }

      // Fade dash afterimages
      for (let i = p.dashTrail.length - 1; i >= 0; i--) {
        p.dashTrail[i].alpha -= dt * 3.2;
        if (p.dashTrail[i].alpha <= 0) p.dashTrail.splice(i, 1);
      }

      // Horizontal move + wall bounds
      p.x += p.vx * dt;
      if (p.x < 8) {
        p.x = 8;
        p.vx = 0;
      } else if (p.x + p.w > this.cfg.WIDTH - 8) {
        p.x = this.cfg.WIDTH - 8 - p.w;
        p.vx = 0;
      }

      // Vertical move + accurate AABB platform collision resolution
      const prevBottom = p.y + p.h;
      p.y += p.vy * dt;
      p.grounded = false;

      for (const plat of this.platforms) {
        const overlapX = p.x + p.w > plat.x && p.x < plat.x + plat.w;
        const nextBottom = p.y + p.h;
        if (overlapX && p.vy >= 0 && prevBottom <= plat.y + 8 && nextBottom >= plat.y) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.grounded = true;
          break;
        }
      }

      // Animation phase
      if (p.grounded && Math.abs(p.vx) > 10) {
        p.animPhase += dt * (Math.abs(p.vx) / 22);
      } else if (p.grounded) {
        p.animPhase += dt * 3;
      }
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
        // Directional steam jet generated from bellows nozzle toward boiler
        this.particles.push({
          x: 268 + (Math.random() - 0.5) * 14,
          y: 315 + (Math.random() - 0.5) * 16,
          vx: 110 + Math.random() * 90,
          vy: -28 + (Math.random() - 0.5) * 32,
          radius: 7 + Math.random() * 9,
          alpha: 0.72,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.35,
        });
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

      // Background volcanic cavern gradient
      const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      bg.addColorStop(0, "#1c1210");
      bg.addColorStop(0.55, "#2b1a14");
      bg.addColorStop(1, "#401a0e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Warm ambient lava glow rising from bottom
      const lavaGlow = ctx.createRadialGradient(WIDTH / 2, HEIGHT + 30, 40, WIDTH / 2, HEIGHT - 40, 460);
      lavaGlow.addColorStop(0, "rgba(255, 110, 30, 0.34)");
      lavaGlow.addColorStop(0.55, "rgba(220, 70, 20, 0.14)");
      lavaGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = lavaGlow;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Layered volcanic rocks & cavern ridges
      this._drawVolcanicRocks(ctx);

      // Rising floating embers
      this._drawEmbers(ctx);

      // Animated erupting geysers
      this._drawGeysers(ctx);

      // Background steam pipes & flanges
      this._drawPipes(ctx);

      // Rotating brass gears
      this._drawGear(ctx, 130, 120, 48, 10, this.gearAngle, "#3b3025");
      this._drawGear(ctx, 760, 150, 56, 12, -this.gearAngle * 0.85, "#3b3025");

      // Industrial furnace glow chamber under boiler
      this._drawFurnace(ctx, 450, 415);

      // Flowing molten lava river beneath catwalk
      this._drawLava(ctx);

      // Metal catwalk / floor plate
      ctx.fillStyle = "#261f1a";
      ctx.fillRect(0, 445, WIDTH, 95);
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 445);
      ctx.lineTo(WIDTH, 445);
      ctx.stroke();

      // Elevated step platform near bellows
      ctx.fillStyle = "#3c3128";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 2;
      ctx.fillRect(245, 365, 96, 14);
      ctx.strokeRect(245, 365, 96, 14);

      // Steam particles behind boiler lip
      this._drawParticles(ctx);

      // Main Boiler Tank
      this._drawBoiler(ctx, 450, 295);

      // Animated Bellows on left
      this._drawBellows(ctx, 215, 315);

      // Analog Pressure Gauge on right
      this._drawPressureGauge(ctx, 705, 290, 92);

      // Linked Furnace Temperature Gauge
      this._drawTemperatureGauge(ctx, 565, 190, 26, 200);

      // Dual Battery Energy Gauges (top right)
      this._drawDualBatteries(ctx, 690, 22);

      // Unified In-Game HUD (top left + top center: health, timer, objectives, pressure, temp)
      this._drawInGameHUD(ctx);

      // Beginner training banner on Level 1
      if (this.level.id === 1 && !this.isGameOver) {
        this._drawBeginnerTip(ctx);
      }

      // Animated Player Character (Steam Engineer)
      this._drawPlayer(ctx);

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

    _createEmbers(count) {
      const embers = [];
      for (let i = 0; i < count; i++) {
        embers.push({
          x: Math.random() * this.cfg.WIDTH,
          y: Math.random() * 440,
          vy: 18 + Math.random() * 34,
          size: 1.5 + Math.random() * 2.5,
          phase: Math.random() * Math.PI * 2,
        });
      }
      return embers;
    }

    _updateEmbers(dt) {
      if (!this.embers) return;
      for (const e of this.embers) {
        e.y -= e.vy * dt;
        e.x += Math.sin(this.elapsed * 2 + e.phase) * 14 * dt;
        if (e.y < -10) {
          e.y = 435;
          e.x = Math.random() * this.cfg.WIDTH;
        }
      }
    }

    _drawEmbers(ctx) {
      if (!this.embers) return;
      for (const e of this.embers) {
        const flicker = 0.45 + 0.45 * Math.sin(this.elapsed * 6 + e.phase);
        ctx.fillStyle = `rgba(255, 185, 75, ${flicker.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _updateGeysers(dt) {
      if (!this.geyserTimers) return;
      const xs = [86, 818];
      for (let i = 0; i < this.geyserTimers.length; i++) {
        this.geyserTimers[i] -= dt;
        if (this.geyserTimers[i] <= 0) {
          this.geyserTimers[i] = 3.2 + Math.random() * 2.5;
          for (let p = 0; p < 10; p++) {
            this.particles.push({
              x: xs[i] + (Math.random() - 0.5) * 18,
              y: 398,
              vx: (Math.random() - 0.5) * 32,
              vy: -135 - Math.random() * 90,
              radius: 8 + Math.random() * 10,
              alpha: 0.52,
              life: 0,
              maxLife: 0.95 + Math.random() * 0.55,
            });
          }
        }
      }
    }

    _drawVolcanicRocks(ctx) {
      // Distant basalt ridge
      ctx.fillStyle = "#241612";
      ctx.beginPath();
      ctx.moveTo(0, 445);
      ctx.lineTo(0, 265);
      ctx.lineTo(95, 225);
      ctx.lineTo(175, 290);
      ctx.lineTo(290, 210);
      ctx.lineTo(410, 285);
      ctx.lineTo(540, 200);
      ctx.lineTo(660, 270);
      ctx.lineTo(790, 215);
      ctx.lineTo(900, 275);
      ctx.lineTo(900, 445);
      ctx.closePath();
      ctx.fill();

      // Foreground jagged rock ledges for geysers
      ctx.fillStyle = "#19110e";
      ctx.beginPath();
      ctx.moveTo(0, 445);
      ctx.lineTo(0, 355);
      ctx.lineTo(60, 385);
      ctx.lineTo(118, 385);
      ctx.lineTo(165, 445);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(900, 445);
      ctx.lineTo(900, 350);
      ctx.lineTo(845, 385);
      ctx.lineTo(785, 388);
      ctx.lineTo(735, 445);
      ctx.closePath();
      ctx.fill();

      // Warm rim highlight on rock tops
      ctx.strokeStyle = "rgba(255, 130, 50, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, 385);
      ctx.lineTo(118, 385);
      ctx.moveTo(785, 388);
      ctx.lineTo(845, 385);
      ctx.stroke();
    }

    _drawGeysers(ctx) {
      const xs = [86, 818];
      for (const gx of xs) {
        ctx.fillStyle = "#3a241b";
        ctx.beginPath();
        ctx.moveTo(gx - 24, 412);
        ctx.lineTo(gx - 12, 386);
        ctx.lineTo(gx + 12, 386);
        ctx.lineTo(gx + 24, 412);
        ctx.closePath();
        ctx.fill();

        const glow = 0.25 + 0.15 * Math.sin(this.elapsed * 5 + gx);
        ctx.fillStyle = `rgba(175, 225, 240, ${glow.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(gx, 386, 12, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawFurnace(ctx, cx, cy) {
      // Brick/iron furnace arch
      ctx.fillStyle = "#2b1d17";
      ctx.strokeStyle = "#5c3b28";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 62, Math.PI, 0);
      ctx.lineTo(cx + 62, 445);
      ctx.lineTo(cx - 62, 445);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Flickering molten furnace core
      const flicker = 0.8 + 0.2 * Math.sin(this.elapsed * 11);
      const fireGrad = ctx.createRadialGradient(cx, 440, 8, cx, 425, 52);
      fireGrad.addColorStop(0, `rgba(255, 235, 130, ${flicker.toFixed(2)})`);
      fireGrad.addColorStop(0.5, `rgba(255, 115, 25, ${(flicker * 0.85).toFixed(2)})`);
      fireGrad.addColorStop(1, "rgba(180, 40, 10, 0)");
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(cx, 425, 48, Math.PI, 0);
      ctx.lineTo(cx + 48, 445);
      ctx.lineTo(cx - 48, 445);
      ctx.closePath();
      ctx.fill();

      // Iron grate bars
      ctx.strokeStyle = "#1c130f";
      ctx.lineWidth = 4;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 16, 392);
        ctx.lineTo(cx + i * 16, 445);
        ctx.stroke();
      }
    }

    _drawLava(ctx) {
      const { WIDTH } = this.cfg;
      const baseY = 432;
      const lavaGrad = ctx.createLinearGradient(0, baseY - 6, 0, 452);
      lavaGrad.addColorStop(0, "#ffcc4d");
      lavaGrad.addColorStop(0.35, "#ff6a1a");
      lavaGrad.addColorStop(1, "#a6240c");

      ctx.fillStyle = lavaGrad;
      ctx.beginPath();
      ctx.moveTo(0, 452);
      for (let x = 0; x <= WIDTH; x += 24) {
        const wave = Math.sin(x * 0.03 + this.elapsed * 2.8) * 3.5;
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(WIDTH, 452);
      ctx.closePath();
      ctx.fill();
    }

    _drawPlayer(ctx) {
      const p = this.player;
      const { COLORS } = this.cfg;

      // Dash afterimage trail
      for (const ghost of p.dashTrail) {
        ctx.fillStyle = `rgba(124, 224, 242, ${(ghost.alpha * 0.65).toFixed(2)})`;
        ctx.beginPath();
        ctx.roundRect(ghost.x + 2, ghost.y + 4, p.w - 4, p.h - 6, 8);
        ctx.fill();
      }

      const cx = p.x + p.w / 2;
      const isRunning = p.grounded && Math.abs(p.vx) > 10;
      const bob = isRunning ? Math.abs(Math.sin(p.animPhase)) * 3 : Math.sin(p.animPhase) * 1.2;
      const legSwing = isRunning ? Math.sin(p.animPhase) * 8 : p.grounded ? 0 : 6;

      ctx.save();
      ctx.translate(cx, p.y + p.h - bob);
      ctx.scale(p.facing, 1);

      // Ground shadow
      if (p.grounded) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        ctx.beginPath();
        ctx.ellipse(0, bob, 16, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Legs
      ctx.strokeStyle = "#2b2019";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, -18);
      ctx.lineTo(-4 - legSwing, -2);
      ctx.moveTo(4, -18);
      ctx.lineTo(4 + legSwing, -2);
      ctx.stroke();

      // Brass backpack tank
      ctx.fillStyle = COLORS.brassDark;
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-15, -38, 8, 18, 3);
      ctx.fill();
      ctx.stroke();

      // Torso / leather apron
      ctx.fillStyle = "#8a5230";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-10, -38, 20, 22, 6);
      ctx.fill();
      ctx.stroke();

      // Arm swing
      ctx.strokeStyle = "#c98b55";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(2, -33);
      ctx.lineTo(2 + legSwing * 0.7, -20);
      ctx.stroke();

      // Head
      ctx.fillStyle = "#f0c89a";
      ctx.beginPath();
      ctx.arc(0, -45, 9, 0, Math.PI * 2);
      ctx.fill();

      // Brass helmet
      ctx.fillStyle = COLORS.brass;
      ctx.beginPath();
      ctx.arc(0, -47, 10, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      // Goggles
      ctx.fillStyle = "#7ce0f2";
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(4, -45, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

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
      const compression = 1 - this.airBladder / 100;
      const squeeze = this.isVenting && this.airBladder > 4
        ? 16 + compression * 26 + Math.sin(this.bellowsPhase) * 6
        : Math.sin(this.bellowsPhase) * 2.5 + compression * 14;
      const w = 132 - squeeze;
      const h = 110 + squeeze * 0.35;
      const x = cx - w / 2;
      const y = cy - h / 2;

      // Highlight ring when engineer is in proximity
      if (this.bellowsNearPlayer) {
        ctx.save();
        ctx.strokeStyle = "rgba(242, 193, 90, 0.55)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x - 20, y - 10, w + 40, h + 20, 12);
        ctx.stroke();
        ctx.restore();
      }

      // Compression air bladder accordion pleats
      const pleats = 4;
      for (let i = 0; i < pleats; i++) {
        const px = x + (i / pleats) * w;
        const pw = Math.max(8, w / pleats - 4);
        ctx.fillStyle = this.isVenting && this.airBladder > 4 ? "#8f5932" : "#6e472b";
        ctx.strokeStyle = COLORS.brass;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(px, y + 6, pw, h - 12, 6);
        ctx.fill();
        ctx.stroke();
      }

      // End nozzle plates
      ctx.fillStyle = this.isVenting && this.airBladder > 4 ? COLORS.brassBright : COLORS.brassDark;
      ctx.fillRect(x - 14, y, 16, h);
      ctx.fillRect(x + w - 4, y + 12, 16, h - 24);

      // Air bladder charge bar under bellows
      const barW = 112;
      const barH = 10;
      const barX = cx - barW / 2;
      const barY = cy + 72;
      ctx.fillStyle = "#181410";
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 4);
      ctx.fill();
      ctx.stroke();

      const fillW = Math.max(0, (barW - 4) * (this.airBladder / 100));
      ctx.fillStyle = this.airBladder > 35 ? "#69d2e7" : COLORS.warn;
      ctx.fillRect(barX + 2, barY + 2, fillW, barH - 4);

      ctx.fillStyle = this.bellowsNearPlayer ? COLORS.brassBright : COLORS.muted;
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const label = this.isVenting && this.airBladder > 4
        ? "GENERATING STEAM"
        : this.bellowsNearPlayer
          ? "BOOST READY (+18%)"
          : "AIR BLADDER";
      ctx.fillText(label, cx, barY + 24);
    }

    _updateTutorial(dt) {
      if (this.level.id !== 1 || !this.tutorial || this.tutorial.step >= 4) return;
      const t = this.tutorial;
      if (t.step === 0 && Math.abs(this.player.vx) > 20) {
        t.step = 1;
      } else if (t.step === 1 && this.isVenting && this.airBladder < 88) {
        t.step = 2;
      } else if (t.step === 2) {
        if (this.temperature >= this.level.tempMin && this.temperature <= this.level.tempMax) {
          t.tempHold += dt;
          if (t.tempHold >= 2) t.step = 3;
        }
      } else if (t.step === 3 && this.player.dashTime > 0) {
        t.step = 4;
      }
    }

    _drawBeginnerTip(ctx) {
      const { WIDTH, COLORS } = this.cfg;
      const t = this.tutorial || { step: 4 };
      const steps = [
        "Step 1/4: Press [A/D] or [←/→] to move",
        "Step 2/4: Hold [SPACE] or Click to compress bellows",
        `Step 3/4: Hold Furnace in ${this.level.tempMin}–${this.level.tempMax}°C (2s)`,
        "Step 4/4: Press [SHIFT] or [E] for high-speed dash",
        "✓ All Tutorial Steps Complete! Master the boilers.",
      ];
      const tip = steps[Math.min(4, t.step)];
      const done = t.step >= 4;

      ctx.save();
      ctx.fillStyle = "rgba(22, 18, 14, 0.88)";
      ctx.strokeStyle = done ? COLORS.safe : COLORS.brassBright;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(WIDTH / 2 - 220, 66, 440, 26, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = done ? "#b9f2c8" : COLORS.brassBright;
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(tip, WIDTH / 2, 83);
      ctx.restore();
    }

    _drawInGameHUD(ctx) {
      const { WIDTH, COLORS } = this.cfg;
      const inSafePressure = this.pressure >= this.level.safeMin && this.pressure <= this.level.safeMax;
      const inSafeTemp = this.temperature >= this.level.tempMin && this.temperature <= this.level.tempMax;

      // Top-left panel: Health + Shift Timer + Objectives
      ctx.fillStyle = "rgba(22, 18, 14, 0.86)";
      ctx.strokeStyle = COLORS.brassDark;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(18, 18, 224, 98, 8);
      ctx.fill();
      ctx.stroke();

      // Health cores
      ctx.fillStyle = COLORS.muted;
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("HEALTH", 28, 35);
      for (let i = 0; i < this.cfg.GAME.INITIAL_INTEGRITY; i++) {
        const hx = 78 + i * 20;
        const alive = i < this.integrity;
        ctx.fillStyle = alive ? "#e05341" : "#3a2d27";
        ctx.strokeStyle = alive ? "#f8a599" : "#5a463c";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(hx, 31, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Shift Timer
      const mins = Math.floor(this.elapsed / 60);
      const secs = Math.floor(this.elapsed % 60);
      const timerStr = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      ctx.fillStyle = COLORS.brassBright;
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(timerStr, 232, 35);

      // Objectives checklist
      const targetScore = this.level.targetScore || 150;
      const obj1Done = Math.floor(this.score) >= targetScore;
      const obj2Done = this.surgesSurvived >= 2;
      const obj3Done = inSafePressure && inSafeTemp;

      ctx.textAlign = "left";
      ctx.font = "bold 9.5px Segoe UI, sans-serif";
      ctx.fillStyle = COLORS.brassBright;
      ctx.fillText("OBJECTIVES", 28, 56);

      ctx.font = "10.5px Segoe UI, sans-serif";
      ctx.fillStyle = obj1Done ? COLORS.safe : COLORS.text;
      ctx.fillText(`${obj1Done ? "✓" : "○"} Score ${targetScore} (${Math.floor(this.score)})`, 28, 72);
      ctx.fillStyle = obj2Done ? COLORS.safe : COLORS.text;
      ctx.fillText(`${obj2Done ? "✓" : "○"} Survive 2 Surges (${this.surgesSurvived}/2)`, 28, 88);
      ctx.fillStyle = obj3Done ? COLORS.safe : COLORS.text;
      ctx.fillText(`${obj3Done ? "✓" : "○"} Balance PSI & Temp`, 28, 104);

      // Top-center compact telemetry pills: Steam Pressure + Furnace Temp
      const pillW = 128;
      const pillH = 38;
      const startX = WIDTH / 2 - pillW - 6;
      const drawPill = (px, label, value, color) => {
        ctx.fillStyle = "rgba(22, 18, 14, 0.86)";
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(px, 18, pillW, pillH, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = COLORS.muted;
        ctx.font = "bold 9px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(label, px + pillW / 2, 31);

        ctx.fillStyle = color;
        ctx.font = "bold 14px Segoe UI, sans-serif";
        ctx.fillText(value, px + pillW / 2, 48);
      };

      const psiColor = inSafePressure ? COLORS.safe : this.pressure > this.level.safeMax ? COLORS.danger : COLORS.warn;
      const tmpColor = inSafeTemp ? COLORS.safe : this.temperature > this.level.tempMax ? COLORS.danger : COLORS.warn;
      drawPill(startX, "STEAM PRESSURE", `${Math.round(this.pressure)} PSI`, psiColor);
      drawPill(WIDTH / 2 + 6, "FURNACE TEMP", `${Math.round(this.temperature)}°C`, tmpColor);
    }

    _drawDualBatteries(ctx, x, y) {
      const cells = [
        { label: "BAT-A VENT", value: this.batteryA, draining: this.isVenting && this.airBladder > 4 && this.batteryA > 2 },
        { label: "BAT-B COOL", value: this.batteryB, draining: this.temperature > this.level.tempMax && this.batteryB > 2 },
      ];

      const { COLORS } = this.cfg;
      const cellW = 178;
      const cellH = 22;

      cells.forEach((cell, i) => {
        const cy = y + i * 32;
        const pct = Math.max(0, Math.min(100, cell.value));

        // Casing
        ctx.fillStyle = "rgba(22, 18, 14, 0.88)";
        ctx.strokeStyle = COLORS.brass;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(x, cy, cellW, cellH, 5);
        ctx.fill();
        ctx.stroke();

        // Battery terminal cap
        ctx.fillStyle = COLORS.brass;
        ctx.fillRect(x + cellW, cy + 6, 5, 10);

        // Charge fill
        const fillW = Math.max(0, (cellW - 6) * (pct / 100));
        ctx.fillStyle = pct > 55 ? COLORS.safe : pct > 25 ? COLORS.warn : COLORS.danger;
        ctx.beginPath();
        ctx.roundRect(x + 3, cy + 3, fillW, cellH - 6, 3);
        ctx.fill();

        // Text readout
        ctx.fillStyle = COLORS.text;
        ctx.font = "bold 10px Segoe UI, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(cell.label, x + 7, cy + 14.5);

        ctx.textAlign = "right";
        const tag = cell.draining ? "USE" : pct < 99.5 ? "CHG" : "OK";
        ctx.fillText(`${Math.round(pct)}% ${tag}`, x + cellW - 7, cy + 14.5);
      });

      // Dash cooldown indicator below batteries
      const dashY = y + 66;
      const ready = this.player.dashCooldown <= 0 && this.batteryA >= 18;
      const cdRatio = Math.max(0, Math.min(1, 1 - this.player.dashCooldown / 0.85));
      ctx.fillStyle = "rgba(22, 18, 14, 0.85)";
      ctx.strokeStyle = ready ? "#7ce0f2" : COLORS.brassDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, dashY, cellW, 18, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ready ? "rgba(124, 224, 242, 0.45)" : "rgba(230, 162, 60, 0.35)";
      ctx.fillRect(x + 2, dashY + 2, (cellW - 4) * cdRatio, 14);

      ctx.fillStyle = ready ? "#7ce0f2" : COLORS.muted;
      ctx.font = "bold 9.5px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ready ? "DASH READY [SHIFT/E]" : `DASH ${this.player.dashCooldown.toFixed(1)}s`, x + cellW / 2, dashY + 12.5);
    }

    _drawTemperatureGauge(ctx, x, y, w, h) {
      const { COLORS } = this.cfg;
      const tMin = this.level.tempMin;
      const tMax = this.level.tempMax;
      const ratio = Math.max(0, Math.min(1, (this.temperature - 100) / 900));
      const inTarget = this.temperature >= tMin && this.temperature <= tMax;

      // Brass thermometer housing
      ctx.fillStyle = "#181410";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.stroke();

      // Safe temperature target band
      const bandTop = y + h - ((tMax - 100) / 900) * h;
      const bandBottom = y + h - ((tMin - 100) / 900) * h;
      ctx.fillStyle = "rgba(78, 184, 108, 0.28)";
      ctx.fillRect(x + 3, bandTop, w - 6, bandBottom - bandTop);

      // Mercury / thermal fill
      const fillH = Math.max(6, (h - 8) * ratio);
      ctx.fillStyle = inTarget
        ? COLORS.safe
        : this.temperature > tMax
          ? COLORS.danger
          : COLORS.warn;
      ctx.beginPath();
      ctx.roundRect(x + 5, y + h - 4 - fillH, w - 10, fillH, 6);
      ctx.fill();

      // Labels
      ctx.fillStyle = COLORS.brassBright;
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FURNACE", x + w / 2, y - 18);
      ctx.fillStyle = inTarget ? COLORS.safe : this.temperature > tMax ? COLORS.danger : COLORS.warn;
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.fillText(`${Math.round(this.temperature)}°C`, x + w / 2, y - 4);

      ctx.fillStyle = COLORS.muted;
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText(`${tMin}–${tMax}°C`, x + w / 2, y + h + 14);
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
