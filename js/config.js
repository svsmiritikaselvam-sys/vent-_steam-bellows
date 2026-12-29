(function (global) {
  "use strict";

  global.VSBConfig = {
    WIDTH: 900,
    HEIGHT: 540,
    MAX_DT: 0.05,
    STORAGE_KEY: "vent_steam_bellows_best_score",

    GAME: {
      INITIAL_INTEGRITY: 3,
      INITIAL_PRESSURE: 45,
      BASE_PRESSURE_RISE: 16,
      MAX_PRESSURE_RISE: 38,
      DIFFICULTY_RAMP_SECONDS: 90,
      VENT_FORCE: 48,
      SAFE_MIN: 35,
      SAFE_MAX: 70,
      SCORE_PER_SECOND: 10,
      DAMAGE_COOLDOWN: 1.25,
      SHAKE_THRESHOLD: 78,
    },

    COLORS: {
      bgTop: "#221c17",
      bgBottom: "#14100d",
      pipe: "#4d4035",
      pipeHighlight: "#705d4d",
      brass: "#d49b38",
      brassBright: "#f2c15a",
      brassDark: "#7d5618",
      copper: "#b0653c",
      iron: "#2f2a26",
      safe: "#4eb86c",
      warn: "#e6a23c",
      danger: "#d94a38",
      steam: "rgba(235, 240, 245, 0.72)",
      text: "#f3ead8",
      muted: "#a6957e",
    },
  };
})(window);
