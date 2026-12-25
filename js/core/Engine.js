import { SpriteRenderer } from "../components/SpriteRenderer.js";
import { CollisionSystem } from "../core/CollisionSystem.js";

export class Engine {
  constructor(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
      throw new Error(`Canvas with id "${canvasId}" not found.`);
    }

    this.canvas = canvas;
    this.ctx = this.canvas.getContext("2d");

    this.lastTime = 0;
    this.gameObjects = [];

    this.virtualWidth = 640;
    this.virtualHeight = 480;
    this.camera = {
      position: { x: 0, y: 0 }, // Camera's position in world space
      scale: 1, // Scale factor (zoom level)
    };
    this.activeScene = null;
    this.debugMode = false;

    // Time control: frame deltas are clamped so a hitch or a background tab
    // can't fling objects through walls, and gameplay time can be frozen
    // (pause menus) or briefly stopped for impact frames (hit-stop).
    this.maxDeltaTime = 1 / 30;
    // Frames are simulated in steps no longer than this, so a max-speed dash
    // (1700 units/s) moves less than half the player's height per collision pass
    // and can't slip past a wall of 40 unit rocks
    this.maxStepTime = 1 / 110;
    this.paused = false;
    this.hitStopTimer = 0;
    this.setupResizeListener();

    this.collisionSystem = new CollisionSystem(this);

    // Static reference to the engine instance (singleton)
    Engine.instance = this;
  }

  loadScene(scene) {
    if (this.activeScene) {
      this.activeScene.destroy(); // Clean up the previous scene
    }
    this.paused = false;
    this.hitStopTimer = 0;
    this.activeScene = scene;
    this.activeScene.start(); // Initialize the new scene
  }

  setupResizeListener() {
    const resizeCanvas = () => {
      const windowWidth = window.innerWidth;
      const windowHeight = window.innerHeight;
      // Render at device resolution (capped) so the hand-drawn sprites stay crisp on HiDPI screens
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

      // Maintain stated aspect ratio
      const aspectRatio = 16 / 9;
      let canvasWidth, canvasHeight;

      if (windowWidth / windowHeight < aspectRatio) {
        // Window is taller than stated aspect ratio
        canvasWidth = windowWidth;
        canvasHeight = windowWidth / aspectRatio;
      } else {
        // Window is wider than stated aspect ratio
        canvasHeight = windowHeight;
        canvasWidth = windowHeight * aspectRatio;
      }

      this.canvas.width = Math.round(canvasWidth * pixelRatio);
      this.canvas.height = Math.round(canvasHeight * pixelRatio);
      this.ctx.imageSmoothingQuality = "high";

      this.updateCameraScale();
    };

    // Attach resize event listener
    window.addEventListener("resize", resizeCanvas);

    // Initial resize
    resizeCanvas();
  }

  updateCameraScale() {
    // e.g. Fit to width or fit to height, or do min to keep aspect ratio
    const scaleX = this.canvas.width / this.virtualWidth;
    const scaleY = this.canvas.height / this.virtualHeight;

    // If you want to fill the entire canvas while maintaining aspect ratio:
    this.camera.scale = Math.min(scaleX, scaleY);
  }

  /**
   * Freezes gameplay for a few frames to sell an impact. Rendering continues.
   * @param {number} duration - Seconds of frozen gameplay time.
   */
  hitStop(duration) {
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  addGameObject(gameObject) {
    // console.log(gameObject.name + " GameObject Added")
    this.gameObjects.push(gameObject);
    if (this.activeScene) {
      this.activeScene.addGameObject(gameObject);
    }
  }

  renderGrid() {
    const ctx = this.ctx;
    const { scale } = this.camera;
    const { x: camX, y: camY } = this.camera.position;

    const gridSize = 50; // Grid cell size in virtual units
    const canvasWidth = this.canvas.width;
    const canvasHeight = this.canvas.height;

    const startX = -Math.ceil(canvasWidth / 2 / scale) + camX;
    const endX = Math.ceil(canvasWidth / 2 / scale) + camX;
    const startY = -Math.ceil(canvasHeight / 2 / scale) + camY;
    const endY = Math.ceil(canvasHeight / 2 / scale) + camY;

    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 100, 0.3)"; // Green grid lines
    ctx.lineWidth = 1;

    // Draw vertical lines
    for (let x = Math.floor(startX / gridSize) * gridSize; x <= endX; x += gridSize) {
      const screenX = (x - camX) * scale + canvasWidth / 2;
      ctx.beginPath();
      ctx.moveTo(screenX, 0);
      ctx.lineTo(screenX, canvasHeight);
      ctx.stroke();
    }

    // Draw horizontal lines
    for (let y = Math.floor(startY / gridSize) * gridSize; y <= endY; y += gridSize) {
      const screenY = (-y + camY) * scale + canvasHeight / 2; // Invert Y-axis
      ctx.beginPath();
      ctx.moveTo(0, screenY);
      ctx.lineTo(canvasWidth, screenY);
      ctx.stroke();
    }

    ctx.restore();
  }

  start() {
    const gameLoop = (currentTime) => {
      const realDeltaTime = this.lastTime ? Math.min((currentTime - this.lastTime) / 1000, this.maxDeltaTime) : 0;
      this.lastTime = currentTime;

      let deltaTime = realDeltaTime;
      if (this.paused) {
        deltaTime = 0;
      } else if (this.hitStopTimer > 0) {
        this.hitStopTimer -= realDeltaTime;
        deltaTime = 0;
      }

      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

      this.gameObjects = this.gameObjects.filter(object => !object.isDestroyed);

      if (!this.activeScene) {
        console.log("No scene loaded dumbass!!")
        return;
      }

      this.gameObjects.sort((a, b) => {
        const aRenderer = a.getComponent(SpriteRenderer);
        const bRenderer = b.getComponent(SpriteRenderer);

        if (aRenderer && bRenderer) {
          return aRenderer.zOrder - bRenderer.zOrder;
        }
        if (aRenderer && !bRenderer) return 1;   // b has no renderer, so a is "on top"
        if (!aRenderer && bRenderer) return -1; // a has no renderer, b is "on top"
        return 0; // neither has a renderer
      });

      // Simulate first, then draw, so every object renders the same post-collision state
      const steps = Math.max(1, Math.ceil(deltaTime / this.maxStepTime));
      const stepTime = deltaTime / steps;
      for (let step = 0; step < steps; step++) {
        for (const object of this.gameObjects) {
          object.update(stepTime);
        }
        if (!this.paused) {
          this.collisionSystem.update(stepTime);
        }
      }

      for (const object of this.gameObjects) {
        object.render(this.ctx);
      }

      if (this.debugMode) {
        this.renderGrid();
        this.collisionSystem.debugDrawColliders();
      }

      requestAnimationFrame(gameLoop);
    };
    requestAnimationFrame(gameLoop);
  }
}