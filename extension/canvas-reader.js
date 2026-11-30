// EDU draws the exercise line into a canvas and deliberately keeps a dummy
// character in the DOM. Capture the strings passed to CanvasRenderingContext2D
// before they are painted so the isolated extension script can read the actual
// visible line without OCR.
(() => {
  if (window.__typewriterAssistCanvasHooked) return;
  window.__typewriterAssistCanvasHooked = true;

  const pending = new WeakMap();
  const originalFillText = CanvasRenderingContext2D.prototype.fillText;
  const originalStrokeText = CanvasRenderingContext2D.prototype.strokeText;

  function record(context, text, x, y) {
    const canvas = context.canvas;
    if (!canvas || canvas.width < 400 || canvas.height < 40) return;

    let state = pending.get(canvas);
    if (!state) {
      state = { runs: [], timer: 0 };
      pending.set(canvas, state);
    }
    const value = String(text);
    state.runs.push({ text: value, x: Number(x) || 0, y: Number(y) || 0,
      width: context.measureText(value).width, color: String(context.fillStyle), font: context.font });
    if (state.runs.length > 120) state.runs.splice(0, state.runs.length - 120);
    if (state.timer) return;

    state.timer = window.requestAnimationFrame(() => {
      state.timer = 0;
      canvas.setAttribute('data-typewriter-assist-draws', JSON.stringify(state.runs));
      state.runs = [];
    });
  }

  CanvasRenderingContext2D.prototype.fillText = function(text, x, y) {
    record(this, text, x, y);
    return originalFillText.apply(this, arguments);
  };
  CanvasRenderingContext2D.prototype.strokeText = function(text, x, y) {
    record(this, text, x, y);
    return originalStrokeText.apply(this, arguments);
  };
})();
