// jsdom no define AnimationEvent y React, sin él, escucharía «webkitAnimationEnd» en vez de «animationend».
// Tiene que estar antes de que se cargue React.
if (typeof window !== "undefined" && !("AnimationEvent" in window)) {
  Object.defineProperty(window, "AnimationEvent", { value: class AnimationEvent extends Event {} });
}
import "@testing-library/jest-dom";
