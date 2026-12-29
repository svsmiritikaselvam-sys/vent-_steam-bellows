# Vent Steam Bellows

An HTML5 Canvas JavaScript game where you operate an industrial steam boiler and bellows system. Keep the pressure needle inside the optimal green zone by venting steam bursts and surviving periodic steam surges.

## Phase 1 Features
- Clean, modular HTML5 Canvas project structure (no external dependencies)
- `requestAnimationFrame` game loop with clamped delta time (`dt`)
- Complete state machine: `MENU`, `PLAYING`, `PAUSED`, `GAME_OVER`
- Keyboard (`Space` / `W` / `ArrowUp`) and pointer/touch input support
- Animated boiler, bellows accordion, rotating brass gears, steam particle system, and analog pressure gauge
- Score, combo multiplier, boiler integrity, and `localStorage` best-score persistence

## Project Structure
```text
vent_steam bellows/
├── index.html      # Entry point, canvas container, HUD & overlays
├── css/
│   └── style.css   # Responsive industrial theme styling
├── js/
│   ├── config.js   # Game constants, pressure thresholds, colors
│   ├── input.js    # Keyboard & pointer/touch input handling
│   ├── game.js     # Simulation logic, particles, Canvas 2D rendering
│   └── engine.js   # Game loop, state management, UI synchronization
├── .gitignore
└── README.md
```

## Controls
- **Hold `Space` / `W` / `ArrowUp` or Click/Tap canvas**: Vent steam with the bellows
- **`P`**: Pause / Resume
- **`R`**: Restart current shift

## How to Run Locally
Open [index.html](index.html) directly in any modern browser, or serve the folder with any static server:
```powershell
python -m http.server 8000
```
Then visit `http://localhost:8000`.
