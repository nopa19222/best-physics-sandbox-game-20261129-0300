// input.js — pointer and keyboard handling for the canvas. Converts
// client coordinates into game coordinates (the canvas is 1280x720
// internally, whatever size it is shown at).

export function toGameCoords(canvas, clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (clientX - r.left) * (canvas.width / r.width),
    y: (clientY - r.top) * (canvas.height / r.height),
  };
}

export function bindPointer(canvas, handlers) {
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* no capture */ }
    handlers.down(toGameCoords(canvas, e.clientX, e.clientY), e);
  });
  canvas.addEventListener('pointermove', (e) => {
    handlers.move(toGameCoords(canvas, e.clientX, e.clientY), e);
  });
  canvas.addEventListener('pointerup', (e) => {
    handlers.up(toGameCoords(canvas, e.clientX, e.clientY), e);
  });
  canvas.addEventListener('pointercancel', (e) => {
    handlers.up(toGameCoords(canvas, e.clientX, e.clientY), e);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function bindKeys(handler) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    handler(e.key.toLowerCase());
  });
}
