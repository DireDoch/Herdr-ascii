// Where everything goes in the Git environment and Usage, from the panel's size alone (never the
// theme). Pure, node-tested. Rectangles are { x, y, w, h } in the px a mod writes.
//
//   full    list on the left; clear zone over the detail on the right
//   clear   same columns, but the detail covers the clear zone when asked for
//   list    no clear zone; the detail, when asked for, goes beside or under the list
//
// view is where the scene's subject stands, whatever is open over it: the clear zone, or
// the right of the list when there is none.
export const PAD = 10, GAP = 8, HEAD = 54, KEYS = 18;

// detail: someone is reading it. expanded: a diff takes all the room the detail can have.
export function place({ width, height, detail = false, expanded = false }) {
  const w = Math.max(0, width - 2 * PAD), top = PAD + HEAD + GAP;
  const h = Math.max(0, height - top - GAP - KEYS - PAD);
  const out = {
    size: w >= 880 && h >= 340 ? "full" : w >= 700 && h >= 220 ? "clear" : "list",
    head: { x: PAD, y: PAD, w, h: HEAD }, list: null, clear: null, detail: null,
    keys: { x: PAD, y: top + h + GAP, w, h: KEYS },
  };
  const side = Math.round((w - GAP) * 0.42), x = PAD + w - side;
  const upper = Math.round((h - GAP) * 0.45);
  out.view = { x, y: top, w: side, h: out.size === "full" ? upper : h };
  const asked = detail || expanded;
  if (out.size === "list" && (!asked || w < 700)) {
    const under = asked ? Math.floor((h - GAP) * (expanded ? 0.7 : 0.55)) : 0;
    out.list = { x: PAD, y: top, w, h: asked ? h - GAP - under : h };
    if (asked) out.detail = { x: PAD, y: top + out.list.h + GAP, w, h: under };
    return out;
  }
  const column = { x, y: top, w: side, h };
  out.list = { x: PAD, y: top, w: w - GAP - side, h };
  if (expanded || (asked && out.size !== "full")) out.detail = column;
  else if (out.size === "clear") out.clear = column;
  else {
    out.clear = { ...column, h: upper };
    out.detail = { ...column, y: top + upper + GAP, h: h - GAP - upper };
  }
  return out;
}

// The same for a scene seen alone: it has the whole panel, edge to edge.
export const placeAlone = ({ width, height }) => ({ view: { x: GAP, y: GAP, w: width - 2 * GAP, h: height - 2 * GAP } });
