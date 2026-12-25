import { GameObject } from "../core/GameObject.js";
import { Actions } from "../utils/Actions.js";

export class InputHandler extends GameObject {
    static instance = null;

    /**
     * @param {Object} config
     * @param {Object} config.keyBindings - An object mapping directions to arrays of keys.
     * Example:
     * {
     *   up: ["w", "arrowup"],
     *   down: ["s", "arrowdown"],
     *   left: ["a", "arrowleft"],
     *   right: ["d", "arrowright"]
     * }
     */
    constructor(config = {}) {
        if (InputHandler.instance) {
            console.log("InputHandler is a singleton and has already been created.");
            return InputHandler.instance;
        }

        super("InputHandler");
        this.persistent = true;

        InputHandler.instance = this;

        // Define default key bindings if not provided
        this.keyBindings = config.keyBindings || {
            up: ["w", "arrowup"],
            down: ["s", "arrowdown"],
            left: ["a", "arrowleft"],
            right: ["d", "arrowright"],
        };

        // Reverse mapping: key -> axis and value
        this.keyMap = this.generateKeyMap(this.keyBindings);

        // Direction tracking with active keys
        this.activeKeys = {
            x: [], // Keys for horizontal movement
            y: [], // Keys for vertical movement
        };
        this.direction = { x: 0, y: 0 }; // Final normalized direction

        // Separate direction vectors for keyboard, gamepad and touch
        this.keyboardDirection = { x: 0, y: 0 };
        this.gamepadDirection = { x: 0, y: 0 };
        this.touchDirection = { x: 0, y: 0 };

        // Flag to determine which input source to use
        this.usingController = false;

        // Gamepad handling
        this.gamepads = {}; // Store connected gamepads
        this.deadzone = 0.2; // Deadzone for analog sticks

        // Action callbacks
        this.actionCallbacks = {}; // { actionName: [callback, ...] }

        // Previous states for gamepad buttons and axes
        this.previousGamepadButtonStates = {}; // { gamepadIndex: [bool, ...] }
        this.previousGamepadAxisStates = {}; // { gamepadIndex: { axisIndex: bool, ... } }

        // Define action key mappings (keys are matched lowercase, so Caps Lock/Shift don't break them)
        this.actionKeyMap = {
            h: Actions.HELP,
            escape: [Actions.BACK, Actions.PAUSE],
            p: Actions.PAUSE,
            " ": Actions.DASH,
            e: Actions.INTERACT,
            // Added mappings for up and down actions
            w: Actions.UP,
            s: Actions.DOWN,
            arrowup: Actions.UP,
            arrowdown: Actions.DOWN,
        };

        // Actions that keep firing while a key is held (menu navigation).
        // Everything else fires once per press, matching the gamepad behaviour.
        this.repeatableActions = new Set([Actions.UP, Actions.DOWN]);

        // Define controller button mappings
        this.controllerButtonActionMap = {
            0: Actions.INTERACT, // A
            1: Actions.BACK,     // B
            2: Actions.DASH,     // X
            3: Actions.HELP,     // Y
            7: Actions.DASH,     // LB
            6: Actions.DASH,     // RB
            9: Actions.PAUSE,    // Start/Menu
            // Added mappings for D-pad up and down
            12: Actions.UP,      // D-pad Up
            13: Actions.DOWN,    // D-pad Down
        };

        // Define controller axis mappings
        this.controllerAxisActionMap = {
            // Left Stick Vertical (usually axis 1)
            1: { // Axis index for vertical movement
                positive: Actions.DOWN, // Pushing down on the joystick
                negative: Actions.UP,    // Pushing up on the joystick
            },
            // You can add more axis mappings here if needed
        };

        // Threshold for axis actions
        this.AXIS_THRESHOLD = 0.5;

        // Debug flag for logging actions
        this.debug = false; // Set to true to enable action logs

        // Attach event listeners
        window.addEventListener("keydown", (e) => this.handleKeyDown(e));
        window.addEventListener("keyup", (e) => this.handleKeyUp(e));
        window.addEventListener("gamepadconnected", (e) => this.handleGamepadConnected(e));
        window.addEventListener("gamepaddisconnected", (e) => this.handleGamepadDisconnected(e));
        // Keyups are lost while the window is unfocused, so forget held keys to avoid "stuck" movement
        window.addEventListener("blur", () => this.releaseAllKeys());

        this.setupTouchControls();
    }

    // -------------------- Touch Handling --------------------

    /**
     * Wires the on-screen controls: a floating stick on the left half of the
     * screen plus dash / interact / pause buttons. They only show up once a
     * finger touches the screen (body.touch-mode), so desktop is unaffected.
     */
    setupTouchControls() {
        const controls = document.querySelector("#touch-controls");
        if (!controls) return;

        const zone = controls.querySelector("#touch-stick-zone");
        const base = controls.querySelector("#touch-stick-base");
        const knob = controls.querySelector("#touch-stick-knob");
        let stickPointer = null;
        let origin = null;

        const moveStick = (e) => {
            if (e.pointerId !== stickPointer) return;
            const radius = base.offsetWidth / 2;
            const dx = e.clientX - origin.x;
            const dy = e.clientY - origin.y;
            const length = Math.hypot(dx, dy);
            const knobDistance = Math.min(length, radius);
            const unitX = length > 0 ? dx / length : 0;
            const unitY = length > 0 ? dy / length : 0;
            knob.style.transform = `translate(${unitX * knobDistance}px, ${unitY * knobDistance}px)`;

            // Full speed well before the rim, so small thumb movements feel responsive
            const strength = Math.min(1, length / (radius * 0.6));
            if (strength < this.deadzone) {
                this.touchDirection = { x: 0, y: 0 };
            } else {
                this.touchDirection = { x: unitX * strength, y: -unitY * strength }; // screen y points down
            }
        };

        const endStick = (e) => {
            if (e.pointerId !== stickPointer) return;
            stickPointer = null;
            this.touchDirection = { x: 0, y: 0 };
            knob.style.transform = "";
            base.classList.remove("active");
        };

        // Touch shows the on-screen controls; a keyboard or mouse (touchscreen laptops,
        // devtools emulation) switches back to the keyboard hints, so both never show at once
        const leaveTouchMode = () => {
            if (!document.body.classList.contains("touch-mode")) return;
            document.body.classList.remove("touch-mode");
            if (stickPointer !== null) endStick({ pointerId: stickPointer });
        };
        window.addEventListener("pointerdown", (e) => {
            if (e.pointerType === "touch") document.body.classList.add("touch-mode");
            else if (e.pointerType === "mouse") leaveTouchMode();
        }, { capture: true });
        window.addEventListener("keydown", leaveTouchMode, { capture: true });

        // After a rotation or resize the last thumb position may lie outside the new
        // control area, so put the resting stick back in its spot
        window.addEventListener("resize", () => {
            if (stickPointer !== null) return;
            base.style.left = "";
            base.style.top = "";
        });

        zone.addEventListener("pointerdown", (e) => {
            if (stickPointer !== null) return;
            e.preventDefault();
            stickPointer = e.pointerId;
            zone.setPointerCapture(e.pointerId);
            origin = { x: e.clientX, y: e.clientY };
            const rect = zone.getBoundingClientRect();
            base.style.left = `${e.clientX - rect.left}px`;
            base.style.top = `${e.clientY - rect.top}px`;
            base.classList.add("active");
            moveStick(e);
        });
        zone.addEventListener("pointermove", moveStick);
        zone.addEventListener("pointerup", endStick);
        zone.addEventListener("pointercancel", endStick);

        const buttonActions = {
            "#touch-dash": Actions.DASH,
            "#touch-interact": Actions.INTERACT,
            "#touch-pause": Actions.PAUSE,
        };
        for (const [selector, action] of Object.entries(buttonActions)) {
            controls.querySelector(selector).addEventListener("pointerdown", (e) => {
                e.preventDefault();
                this.emit(action, this.gameObject);
            });
        }
    }

    /**
     * Clears all held movement keys.
     */
    releaseAllKeys() {
        this.activeKeys.x = [];
        this.activeKeys.y = [];
        this.updateKeyboardDirection();
    }

    /**
     * Retrieves the singleton instance of InputHandler.
     * @returns {InputHandler}
     */
    static getInstance() {
        if (!InputHandler.instance) {
            InputHandler.instance = new InputHandler();
        }
        return InputHandler.instance;
    }

    /**
     * Generates a reverse mapping from key to movement axis and value.
     * @param {Object} keyBindings
     * @returns {Object} keyMap
     */
    generateKeyMap(keyBindings) {
        const map = {};
        for (const direction in keyBindings) {
            const keys = keyBindings[direction];
            keys.forEach(key => {
                const lowerKey = key.toLowerCase();
                if (direction === "up") {
                    map[lowerKey] = { axis: "y", value: 1 };
                } else if (direction === "down") {
                    map[lowerKey] = { axis: "y", value: -1 };
                } else if (direction === "left") {
                    map[lowerKey] = { axis: "x", value: -1 };
                } else if (direction === "right") {
                    map[lowerKey] = { axis: "x", value: 1 };
                }
            });
        }
        return map;
    }

    /**
     * Registers a callback for a specific action.
     * @param {string} action - The action to listen for.
     * @param {Function} callback - The callback to execute when the action is triggered.
     */
    on(action, callback) {
        if (!this.actionCallbacks[action]) {
            this.actionCallbacks[action] = [];
        }
        this.actionCallbacks[action].push(callback);
    }

    /**
     * Unregisters a callback previously passed to on().
     * @param {string} action - The action the callback was registered for.
     * @param {Function} callback - The exact callback function to remove.
     */
    off(action, callback) {
        const callbacks = this.actionCallbacks[action];
        if (!callbacks) return;
        this.actionCallbacks[action] = callbacks.filter(cb => cb !== callback);
    }

    /**
     * Emits an action, invoking all registered callbacks.
     * Also logs the action if debug mode is enabled.
     * @param {string} action - The action to emit.
     * @param {GameObject|Gamepad} collector - The GameObject or Gamepad that triggered the action.
     */
    emit(action, collector) {
        if (this.debug) {
            console.log(`Action Emitted: ${action} by ${collector instanceof GameObject ? collector.name : 'Something'}`);
        }
        if (this.actionCallbacks[action]) {
            // Copy so callbacks can unsubscribe (e.g. a player being destroyed) mid-emit
            [...this.actionCallbacks[action]].forEach(callback => callback(collector));
        }
        if (action == Actions.INTERACT || action == Actions.DASH) {
            document.activeElement.click();
        }
    }

    /**
     * Handles keydown events for keyboard input.
     * @param {KeyboardEvent} event
     */
    handleKeyDown(event) {
        const key = event.key;

        // Handle movement keys
        if (this.keyMap[key.toLowerCase()]) {
            event.preventDefault(); // Prevent default behavior for mapped keys
            const { axis, value } = this.keyMap[key.toLowerCase()];
            this.addKey(axis, value);
            this.updateKeyboardDirection();
            this.usingController = false; // Switch to keyboard input
        }

        // Handle action keys
        const mappedActions = this.actionKeyMap[key.toLowerCase()];
        if (mappedActions) {
            event.preventDefault(); // Prevent default behavior for mapped keys
            const actions = Array.isArray(mappedActions) ? mappedActions : [mappedActions];
            actions
                .filter(action => !event.repeat || this.repeatableActions.has(action))
                .forEach(action => this.emit(action, this.gameObject)); // 'collector' is the InputHandler's GameObject
            // Note: For toggle actions like pause, you might want to handle state here
        }
    }

    /**
     * Handles keyup events for keyboard input.
     * @param {KeyboardEvent} event
     */
    handleKeyUp(event) {
        const key = event.key.toLowerCase();

        // Handle movement keys
        if (this.keyMap[key]) {
            event.preventDefault(); // Prevent default behavior for mapped keys
            const { axis, value } = this.keyMap[key];
            this.removeKey(axis, value);
            this.updateKeyboardDirection();
            this.usingController = false; // Switch to keyboard input
        }

        // Handle action keys (if actions need to respond to key releases)
        // For now, actions are triggered on keydown only
    }

    /**
     * Adds a key to the activeKeys tracking.
     * @param {string} axis
     * @param {number} value
     */
    addKey(axis, value) {
        if (!this.activeKeys[axis].includes(value)) {
            this.activeKeys[axis].push(value);
        }
    }

    /**
     * Removes a key from the activeKeys tracking.
     * @param {string} axis
     * @param {number} value
     */
    removeKey(axis, value) {
        this.activeKeys[axis] = this.activeKeys[axis].filter((key) => key !== value);
    }

    /**
     * Updates the keyboardDirection based on activeKeys.
     */
    updateKeyboardDirection() {
        // Get the last active key for each axis
        const lastX = this.activeKeys.x[this.activeKeys.x.length - 1] || 0;
        const lastY = this.activeKeys.y[this.activeKeys.y.length - 1] || 0;

        // Set keyboard direction based on active keys
        this.keyboardDirection.x = lastX;
        this.keyboardDirection.y = lastY;

        // Normalize direction if necessary
        const magnitude = Math.sqrt(this.keyboardDirection.x ** 2 + this.keyboardDirection.y ** 2);
        if (magnitude > 1) {
            this.keyboardDirection.x /= magnitude;
            this.keyboardDirection.y /= magnitude;
        }
    }

    /**
     * Retrieves the normalized direction vector.
     * @returns {Object} direction
     */
    getNormalizedDirection() {
        return this.direction;
    }

    // -------------------- Gamepad Handling --------------------

    /**
     * Handles gamepad connection events.
     * @param {GamepadEvent} event
     */
    handleGamepadConnected(event) {
        const gamepad = event.gamepad;
        this.gamepads[gamepad.index] = gamepad;
        console.log(`Gamepad connected: ${gamepad.id}`);

        // Initialize previous button and axis states
        this.previousGamepadButtonStates[gamepad.index] = gamepad.buttons.map(b => b.pressed);
        this.previousGamepadAxisStates[gamepad.index] = {};
        for (const axisIndex in this.controllerAxisActionMap) {
            this.previousGamepadAxisStates[gamepad.index][axisIndex] = {
                positive: false,
                negative: false,
            };
        }
    }

    /**
     * Handles gamepad disconnection events.
     * @param {GamepadEvent} event
     */
    handleGamepadDisconnected(event) {
        const gamepad = event.gamepad;
        delete this.gamepads[gamepad.index];
        delete this.previousGamepadButtonStates[gamepad.index];
        delete this.previousGamepadAxisStates[gamepad.index];
        console.log(`Gamepad disconnected: ${gamepad.id}`);
    }

    /**
     * Polls connected gamepads and updates the gamepadDirection accordingly.
     * This should be called every frame within the update method.
     */
    pollGamepads() {
        const connectedGamepads = navigator.getGamepads ? navigator.getGamepads() : [];

        let anyGamepadInput = false;
        // Reset gamepadDirection
        this.gamepadDirection = { x: 0, y: 0 };

        for (let gp of connectedGamepads) {
            if (gp) {
                // Update gamepad reference
                this.gamepads[gp.index] = gp;

                // Initialize previous states if not present
                if (!this.previousGamepadButtonStates[gp.index]) {
                    this.previousGamepadButtonStates[gp.index] = gp.buttons.map(b => b.pressed);
                }
                if (!this.previousGamepadAxisStates[gp.index]) {
                    this.previousGamepadAxisStates[gp.index] = {};
                    for (const axisIndex in this.controllerAxisActionMap) {
                        this.previousGamepadAxisStates[gp.index][axisIndex] = {
                            positive: false,
                            negative: false,
                        };
                    }
                }

                // Handle button actions
                for (const buttonIndex in this.controllerButtonActionMap) {
                    const action = this.controllerButtonActionMap[buttonIndex];
                    const pressed = gp.buttons[buttonIndex].pressed;
                    const wasPressed = this.previousGamepadButtonStates[gp.index][buttonIndex];

                    if (pressed && !wasPressed) {
                        // Button was just pressed
                        this.emit(action, gp); // 'collector' is the Gamepad object
                    }

                    // Update previous button state
                    this.previousGamepadButtonStates[gp.index][buttonIndex] = pressed;
                }

                // Handle axis actions
                for (const axisIndex in this.controllerAxisActionMap) {
                    const axisConfig = this.controllerAxisActionMap[axisIndex];
                    const axisValue = gp.axes[axisIndex];
                    const isPositive = axisValue > this.AXIS_THRESHOLD;
                    const isNegative = axisValue < -this.AXIS_THRESHOLD;

                    const wasPositive = this.previousGamepadAxisStates[gp.index][axisIndex].positive;
                    const wasNegative = this.previousGamepadAxisStates[gp.index][axisIndex].negative;

                    // Check for positive direction crossing the threshold
                    if (isPositive && !wasPositive) {
                        this.emit(axisConfig.positive, gp);
                    }

                    // Check for negative direction crossing the threshold
                    if (isNegative && !wasNegative) {
                        this.emit(axisConfig.negative, gp);
                    }

                    // Update previous axis states
                    this.previousGamepadAxisStates[gp.index][axisIndex].positive = isPositive;
                    this.previousGamepadAxisStates[gp.index][axisIndex].negative = isNegative;

                    if (isPositive || isNegative) {
                        anyGamepadInput = true;
                        // For dash, direction might not matter, but if needed, modify here
                        // Example: this.gamepadDirection.x += some_value;
                        // For now, we leave it as 0
                    }
                }

                // Process Left Stick (axes[0], axes[1]) for movement
                let lsX = gp.axes[0];
                let lsY = gp.axes[1];

                // Apply deadzone
                if (Math.abs(lsX) < this.deadzone) lsX = 0;
                if (Math.abs(lsY) < this.deadzone) lsY = 0;

                // In many gamepad APIs, up is -1 on Y axis
                lsY = -lsY;

                // Process DPad (buttons 12: up, 13: down, 14: left, 15: right)
                const dpadUp = gp.buttons[12]?.pressed;
                const dpadDown = gp.buttons[13]?.pressed;
                const dpadLeft = gp.buttons[14]?.pressed;
                const dpadRight = gp.buttons[15]?.pressed;

                // Map DPad to direction
                let dpadX = 0;
                let dpadY = 0;
                if (dpadLeft) dpadX -= 1;
                if (dpadRight) dpadX += 1;
                if (dpadUp) dpadY += 1;
                if (dpadDown) dpadY -= 1;

                // Combine Left Stick and DPad
                let combinedX = lsX + dpadX;
                let combinedY = lsY + dpadY;

                // Clamp combined values to [-1, 1]
                combinedX = Math.max(-1, Math.min(1, combinedX));
                combinedY = Math.max(-1, Math.min(1, combinedY));

                // Normalize if necessary
                const magnitude = Math.sqrt(combinedX ** 2 + combinedY ** 2);
                if (magnitude > 1) {
                    combinedX /= magnitude;
                    combinedY /= magnitude;
                }

                // Accumulate gamepad direction
                this.gamepadDirection.x += combinedX;
                this.gamepadDirection.y += combinedY;

                // Check if any gamepad input is active
                if (combinedX !== 0 || combinedY !== 0) {
                    anyGamepadInput = true;
                }
            }
        }

        // If any gamepad has input, set 'usingController' to true and set gamepadDirection
        if (anyGamepadInput) {
            this.usingController = true;
            // If multiple gamepads, average their inputs
            const numGamepads = Object.keys(this.gamepads).length;
            if (numGamepads > 1) {
                this.gamepadDirection.x /= numGamepads;
                this.gamepadDirection.y /= numGamepads;
            }

            // Normalize gamepadDirection if necessary
            const magnitude = Math.sqrt(this.gamepadDirection.x ** 2 + this.gamepadDirection.y ** 2);
            if (magnitude > 1) {
                this.gamepadDirection.x /= magnitude;
                this.gamepadDirection.y /= magnitude;
            }

        } else {
            // No gamepad input detected
            this.usingController = false;
            this.gamepadDirection = { x: 0, y: 0 };
        }
    }

    /**
     * Override the update method to include gamepad polling and direction updating.
     * @param {number} deltaTime
     */
    update(deltaTime) {
        // Poll gamepads every frame
        this.pollGamepads();

        // Update direction based on active input source
        if (this.touchDirection.x !== 0 || this.touchDirection.y !== 0) {
            this.direction.x = this.touchDirection.x;
            this.direction.y = this.touchDirection.y;
        } else if (this.usingController) {
            this.direction.x = this.gamepadDirection.x;
            this.direction.y = this.gamepadDirection.y;
        } else {
            this.direction.x = this.keyboardDirection.x;
            this.direction.y = this.keyboardDirection.y;
        }

        // No need to normalize here, as it's done in updateKeyboardDirection and pollGamepads
    }

    /**
     * Enables debug logging for input actions.
     */
    enableDebug() {
        this.debug = true;
    }

    /**
     * Disables debug logging for input actions.
     */
    disableDebug() {
        this.debug = false;
    }

    /**
     * Triggers a rumble (vibration) effect on specified gamepads.
     * @param {number[]} gamepadIndices - Array of gamepad indices to rumble. If empty, rumble all.
     * @param {number} duration - Duration of the vibration in milliseconds.
     * @param {number} strongMagnitude - Strength of the strong vibration (0.0 to 1.0).
     * @param {number} weakMagnitude - Strength of the weak vibration (0.0 to 1.0).
     */
    triggerRumble(gamepadIndices = [], duration = 200, strongMagnitude = 0.5, weakMagnitude = 0.5) {
        const targets = gamepadIndices.length > 0 ? gamepadIndices : Object.keys(this.gamepads);

        targets.forEach(index => {
            const gamepad = this.gamepads[index];
            if (gamepad && gamepad.vibrationActuator) {
                try {
                    gamepad.vibrationActuator.playEffect("dual-rumble", {
                        startDelay: 0,
                        duration: duration,
                        strongMagnitude: strongMagnitude,
                        weakMagnitude: weakMagnitude
                    });
                    if (this.debug) {
                        console.log(`Rumble triggered on gamepad ${gamepad.id}`);
                    }
                } catch (error) {
                    console.error(`Failed to trigger rumble on gamepad ${gamepad.id}:`, error);
                }
            } else {
                if (this.debug) {
                    console.log(`Gamepad ${gamepad.id} does not support vibration or is not connected.`);
                }
            }
        });
    }
}
