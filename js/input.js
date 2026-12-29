(function (global) {
  "use strict";

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.isVenting = false;
      this.left = false;
      this.right = false;
      this.jump = false;
      this.dash = false;
      this.onPauseToggle = null;
      this.onRestart = null;

      this._handleKeyDown = this._handleKeyDown.bind(this);
      this._handleKeyUp = this._handleKeyUp.bind(this);
      this._handlePointerDown = this._handlePointerDown.bind(this);
      this._handlePointerUp = this._handlePointerUp.bind(this);
    }

    attach() {
      window.addEventListener("keydown", this._handleKeyDown);
      window.addEventListener("keyup", this._handleKeyUp);
      this.canvas.addEventListener("pointerdown", this._handlePointerDown);
      window.addEventListener("pointerup", this._handlePointerUp);
      window.addEventListener("pointercancel", this._handlePointerUp);
    }

    detach() {
      window.removeEventListener("keydown", this._handleKeyDown);
      window.removeEventListener("keyup", this._handleKeyUp);
      this.canvas.removeEventListener("pointerdown", this._handlePointerDown);
      window.removeEventListener("pointerup", this._handlePointerUp);
      window.removeEventListener("pointercancel", this._handlePointerUp);
    }

    reset() {
      this.isVenting = false;
      this.left = false;
      this.right = false;
      this.jump = false;
      this.dash = false;
    }

    _handleKeyDown(event) {
      const code = event.code;
      if (code === "Space") {
        event.preventDefault();
        this.isVenting = true;
      } else if (code === "ArrowLeft" || code === "KeyA") {
        event.preventDefault();
        this.left = true;
      } else if (code === "ArrowRight" || code === "KeyD") {
        event.preventDefault();
        this.right = true;
      } else if (code === "ArrowUp" || code === "KeyW") {
        event.preventDefault();
        this.jump = true;
      } else if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyE") {
        this.dash = true;
      } else if (code === "KeyP" && typeof this.onPauseToggle === "function") {
        this.onPauseToggle();
      } else if (code === "KeyR" && typeof this.onRestart === "function") {
        this.onRestart();
      }
    }

    _handleKeyUp(event) {
      const code = event.code;
      if (code === "Space") {
        this.isVenting = false;
      } else if (code === "ArrowLeft" || code === "KeyA") {
        this.left = false;
      } else if (code === "ArrowRight" || code === "KeyD") {
        this.right = false;
      } else if (code === "ArrowUp" || code === "KeyW") {
        this.jump = false;
      } else if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyE") {
        this.dash = false;
      }
    }

    _handlePointerDown(event) {
      event.preventDefault();
      this.isVenting = true;
    }

    _handlePointerUp() {
      this.isVenting = false;
    }
  }

  global.VSBInput = InputManager;
})(window);
