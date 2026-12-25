# Copperfall
![screenshot](assets/screenshots/screenshot-1.png)

[Play in Your Browser](https://chifunt.github.io/copperfall/) · [Engineering Writeup](https://www.joshuatjhie.com/projects/copperfall)
---
**Copperfall** is a custom 2D JavaScript/Canvas game engine and game project made for the first semester project of Creative Computing @ St. Pölten University of Applied Sciences, featuring:

- A **custom game loop** (`Engine.js`) with scenes, game objects, and components (Inspired by Unity).  
- An **entity-component system** to easily add and remove behaviors (colliders, sprite rendering, etc.).  
- A **collision system** for both triggers (e.g. pick-up zones) and physics-like collisions (e.g. rocks).  
- **Input handling** that supports keyboard, gamepad and touch, plus event-based “actions” (e.g., “dash,” “interact”).  
- A flexible **UI** system using HTML/CSS menus, tooltips, and event-driven transitions.  
- A **chunk-based “world”** generator that loads map data from small 8×8 pixel images, spawns GameObjects accordingly, and splices them into the main scene on demand.

---

### How to Play

Collect copper, find your way back to the crashed ship and repair it twice to escape. The compass arrow at the edge of the screen points to the ship.

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | W A S D | Left stick | Drag anywhere on the left side |
| Dash (breaks cracked rocks, defeats enemies) | Space | X | DASH |
| Open the ship menu (when standing at the ship) | E | A | SHIP |
| Pause / resume | Esc or P | Start | II |
| Ship menu: navigate / buy / close | W S / Space / Esc | Stick / A / B | Tap / tap / ✕ |

Pausing really pauses: enemies, timers and dash cooldowns freeze until you press Resume. The ship menu also freezes the world, and the game pauses itself when the window loses focus. The touch controls appear after the first touch on the screen, hide while a menu is open, and give way to the keyboard hints again when you press a key or click the mouse.

---

### Directory Overview

```plaintext
.
├── assets/               # Images, audio, fonts, and screenshots
├── css/                  # Stylesheets (style.css)
├── js/
│   ├── components/       # Reusable components for GameObjects
│   ├── core/             # Engine classes: Engine, GameObject, Scene, etc.
│   ├── gameobjects/      # Specific GameObject subclasses (Player, Enemies, Rock...)
│   │   └── chunks/       # Chunk-based generation logic (BaseChunk, StarterChunk, etc.)
│   ├── scenes/           # Scene definitions (MainMenuScene, MainScene, etc.)
│   └── utils/            # Helper modules (SoundManager, EasingFunctions, etc.)
├── index.html            # The main HTML entry point
├── README.md             # Project summary & usage instructions
└── ... (other files)
```

#### Key Files & Folders

1. **`js/core/Engine.js`**  
   - The main engine, handling:
     - Game loop / requestAnimationFrame (frame time is clamped to 1/30 s and simulated in steps of at most 1/110 s, so fast dashes can't pass through walls)  
     - Pause (`engine.paused`) and short impact freezes (`engine.hitStop(seconds)`)  
     - Loading/destroying Scenes  
     - Maintaining a list of active GameObjects  
     - Camera position & scale  

2. **`js/core/GameObject.js`**  
   - Base class for all objects.  
   - Has a `Transform` and a list of `Components`.

3. **`js/components`**  
   - Each file is a `Component` that can be attached to a `GameObject`:  
     - **`SpriteRenderer`** (draws images)  
     - **`BoxCollider`, `CircleCollider`**, etc.  
     - **`Rigidbody`** (marks an object as moving; collision pairs are only tested when at least one side has one)  
     - **`ScreenShake`**, **`SquashAndStretch`**, etc.

4. **`js/gameobjects`**  
   - Prebuilt specialized `GameObject`s (e.g. `Player.js`, `Rock.js`, `Spaceship.js`, `EnemyFast.js`, etc.).  
   - **`InputHandler.js`**: Singleton that polls keyboard, gamepad and the on-screen touch controls, emits action events.  
   - **`UIManager.js` & `ToolTipManager.js`**: Show/hide UI overlays (menus, tooltips).  
   - **`ChunkManager.js`** & **`chunks/`**: Generates the world in “chunks” and loads objects from small PNG map “blueprints.”

5. **`js/scenes`**  
   - Scenes like **`MainMenuScene`** or **`MainScene`** define which objects get created, their arrangement, etc.

6. **`js/utils`**  
   - **`SoundManager.js`** with `SoundEffects.js` for playing audio clips.  
   - **`EasingFunctions.js`**: standard easing formulas for animations.  
   - **`Actions.js`**: enumerates game-wide action names (e.g. `DASH`, `INTERACT`).

[Engine Documentation](documentation.md)
---

### Run Locally

1. Serve the repository with a local HTTP server, for example `python3 -m http.server 8080`, then open `http://localhost:8080`.  
2. No special build steps are required; the `.js` files are ES modules imported in `main.js`.  

Use the browser version above for a quick look, or read the portfolio writeup for diagrams, debug views, and implementation details.

---

### Screenshots
![screenshot](assets/screenshots/screenshot-2.png)
![screenshot](assets/screenshots/screenshot-3.png)
![screenshot](assets/screenshots/screenshot-4.png)
![screenshot](assets/screenshots/screenshot-5.png)

