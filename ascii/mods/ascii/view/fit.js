// Where the picture goes in its box. Pure, node-tested.

// zoom 1 = the whole picture in sight. A drawing (vector) fills the box; a photo or an icon
// is never blown up unless asked.
export function fit({ w, h, vector = false }, box, zoom = 1) {
  const k = Math.min(box.width / w, box.height / h, vector ? Infinity : 1) * zoom;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

// pan: how far the picture's centre is from the box's.
export function clampPan(pan, size, box) {
  const hold = (v, over) => { const m = Math.max(0, over / 2); return Math.max(-m, Math.min(m, v)) || 0; };
  return { x: hold(pan.x, size.width - box.width), y: hold(pan.y, size.height - box.height) };
}
