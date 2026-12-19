// Keyboard and mouse flight controls.
//
// Arrows / WASD fly the plane (up = nose down, like a real stick, unless
// the pilot flips it with I), Shift and Ctrl work the throttle, Space is
// the airbrake. Moving the mouse also steers: the offset from screen
// centre becomes bank and pitch, and holding the mouse button boosts the
// throttle. Both feed the same axes in world.stepFlight.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, active: false };
  const events = [];
  let invertPitch = false;

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    if (!keys.has(k)) events.push(k);
    keys.add(k);
    if (k === 'i') invertPitch = !invertPitch;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('mousedown', () => { mouse.down = true; events.push('click'); });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('mouseleave', () => { mouse.active = false; });

  function axes() {
    let rollIn = 0;
    let pitchIn = 0;
    let throttleIn = 0;
    if (keys.has('arrowleft') || keys.has('a')) rollIn -= 1;
    if (keys.has('arrowright') || keys.has('d')) rollIn += 1;
    // Stick convention: pull back (down arrow / S) to climb.
    if (keys.has('arrowdown') || keys.has('s')) pitchIn += 1;
    if (keys.has('arrowup') || keys.has('w')) pitchIn -= 1;
    if (invertPitch) pitchIn = -pitchIn;
    if (keys.has('shift')) throttleIn += 1;
    if (keys.has('control')) throttleIn -= 1;
    if (keys.has('+') || keys.has('=')) throttleIn += 1;
    if (keys.has('-') || keys.has('_')) throttleIn -= 1;

    if (mouse.active && rollIn === 0 && pitchIn === 0) {
      const dead = 0.08;
      rollIn = Math.abs(mouse.x) > dead ? mouse.x * 1.15 : 0;
      pitchIn = Math.abs(mouse.y) > dead ? -mouse.y * 0.95 : 0;
      if (invertPitch) pitchIn = -pitchIn;
    }
    if (mouse.down) throttleIn += 1;
    return {
      rollIn: Math.max(-1, Math.min(1, rollIn)),
      pitchIn: Math.max(-1, Math.min(1, pitchIn)),
      throttleIn,
      brake: keys.has(' '),
    };
  }

  function drainEvents() {
    return events.splice(0, events.length);
  }

  return { axes, drainEvents, isInvertPitch: () => invertPitch };
}
