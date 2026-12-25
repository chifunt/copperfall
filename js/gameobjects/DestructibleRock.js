import { GameObject } from "../core/GameObject.js";
import { SpriteRenderer } from "../components/SpriteRenderer.js";
import { BoxCollider } from "../components/BoxCollider.js";
import { ScreenShake } from "../components/ScreenShake.js";
import { InputHandler } from "./InputHandler.js";
import { DropShadow } from "../components/DropShadow.js";
import { ParticleSystemObject } from "./ParticleSystemObject.js";
import { Engine } from "../core/Engine.js";
import { soundManager } from '../utils/SoundManager.js';
import { SoundEffects } from '../utils/SoundEffects.js';

export class DestructibleRock extends GameObject {
  constructor(posx = 0, posy = 0) {
    super("DestructibleRock");

    // Set initial position and scale
    this.transform.position = { x: posx, y: posy };
    this.transform.scale = { x: 0.158, y: 0.158 };

    const rotations = [90, 180, 270];
    const randomRotationDegrees = rotations[Math.floor(Math.random() * rotations.length)];
    this.transform.rotation = randomRotationDegrees;

    // Add SpriteRenderer
    const img = new Image();
    img.src = new URL("../../assets/images/destructible-rock.png", import.meta.url).href;
    img.onload = () => {
      this.addComponent(new SpriteRenderer(img, { pivot: "center", zOrder: 3 }));
    };

    const dropShadow = new DropShadow({
      offset: { x: 0, y: -23 },
      width: 350,
      height: 100,
      color: "#00002266",
      zOrderOffset: -10,
    });
    this.addComponent(dropShadow);

    this.rockBurst = new ParticleSystemObject("RockBurst", {
      burst: true,
      burstCount: 20,
      spawnRadius: 40,
      color: "#6e6a86aa",
      particleLifetime: 0.6,
      sizeOverTime: true,
      playOnWake: false,
      loop: false,
      duration: 0.1, // only needed if we want the system to auto-destroy after
      startSize: 10
    });
    this.rockBurst.transform.position = this.transform.position;

    const mainCollider = new BoxCollider({
      width: 40,
      height: 40,
      offset: { x: 0, y: 0 },
      isTrigger: false,
    });
    this.addComponent(mainCollider);
    const triggerCollider = new BoxCollider({
      width: 40,
      height: 40,
      offset: { x: 0, y: 0 },
      isTrigger: true,
    });
    this.addComponent(triggerCollider);

    triggerCollider.onTriggerStay = (other) => {
      if (this.isDestroyed) return; // already broken earlier in this collision pass
      if (other.gameObject.name !== "Player") return;
      if (!other.gameObject.isDashing) return;
      // console.log("PLAYER BROKE ROCK");
      this.rockBurst.playSystem();
      if (ScreenShake.instance) {
        ScreenShake.instance.trigger(
          0.25,   // duration in seconds
          0,  // blendInTime in seconds
          0.1,  // blendOutTime in seconds
          6,     // amplitude
          20     // frequency
        );
      }
      InputHandler.getInstance().triggerRumble(200, 100, .2, .5);
      soundManager.playSound(SoundEffects.ROCK);
      Engine.instance.hitStop(0.035);
      this.destroy();
    }
  }
}
