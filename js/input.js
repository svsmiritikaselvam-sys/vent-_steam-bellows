(function (global) {
  "use strict";

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.isVenting = false;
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
    }

    _handleKeyDown(event) {
      const code = event.code;
      if (code === "Space" || code === "ArrowUp" || code === "KeyW") {
        event.preventDefault();
        this.isVenting = true;
      } else if (code === "KeyP" && typeof this.onPauseToggle === "function") {
        this.onPauseToggle();
      } else if (code === "KeyR" && typeof this.onRestart === "function") {
        this.onRestart();
      }
    }

    _handleKeyUp(event) {
      const code = event.code;
      if (code === "Space" || code === "ArrowUp" || code === "KeyW") {
        this.isVenting = false;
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
