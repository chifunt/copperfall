import { Component } from "../core/Component.js";
import { Engine } from "../core/Engine.js";

export class SpriteRenderer extends Component {
  constructor(image, options = {}) {
    super();
    this.image = image;
    this.pivot = options.pivot || "center"; // can be "center" or "bottom"
    this.zOrder = options.zOrder || 0;
    this.flipX = false;
    this.verticalOffset = 0;
    this.opacity = 1; // 0..1, multiplied into the canvas alpha when drawing
  }

  /**
   * Sets a new image for this sprite.
   * @param {HTMLImageElement} newImage - The new image to use.
   */
  setImage(newImage) {
    this.image = newImage;
  }

  /**
   * Sets the vertical offset for the sprite.
   * @param {number} offset - The vertical offset in game units.
   */
  setVerticalOffset(offset) {
    this.verticalOffset = offset;
  }

  /**
   * Renders the sprite on the canvas with the applied vertical offset.
   * @param {CanvasRenderingContext2D} ctx - The canvas rendering context.
   */
  render(ctx) {
    const engine = Engine.instance;
    const camera = engine.camera;

    const transform = this.gameObject.transform;
    const { x: worldX, y: worldY } = transform.position;
    const { x: scaleX, y: scaleY } = transform.scale;
    const rotation = transform.rotationInRadians;

    // Apply vertical offset
    const modifiedWorldY = worldY + this.verticalOffset;

    // Convert world coordinates to canvas coordinates
    const canvasX =
      (worldX - camera.position.x) * camera.scale + engine.canvas.width / 2;
    const canvasY =
      (-modifiedWorldY + camera.position.y) * camera.scale +
      engine.canvas.height / 2; // invert y

    // Save context and apply transforms
    ctx.save();
    ctx.globalAlpha *= this.opacity;
    ctx.translate(canvasX, canvasY);
    // Check if horizontally flipped
    ctx.rotate(this.flipX ? -rotation : rotation);
    const finalScaleX = this.flipX ? -scaleX : scaleX;
    ctx.scale(finalScaleX * camera.scale, scaleY * camera.scale);

    // Draw from pivot
    const width = this.image.width;
    const height = this.image.height;

    if (this.pivot === "bottom") {
      // Keep bottom anchored at transform.position
      ctx.drawImage(this.image, -width / 2, -height);
    } else {
      // Center pivot (default)
      ctx.drawImage(this.image, -width / 2, -height / 2);
    }

    ctx.restore();
  }
}
