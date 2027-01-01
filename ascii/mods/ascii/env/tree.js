// Git tree: the history's list, with its exact graph drawn beside each commit.
import { div, PathBuilder } from "gpui-kit";
import { h_flex } from "gpui-base";
import { age, plural } from "./rows.js";
import { ROW, inside, frame, lines, line, cell, rest, label, empty, button } from "./frame.js";

const LANE = 14, NARROWEST = 4, MID = ROW / 2;

// Lanes get closer together before the graph takes more than 40 % of the list; past
// that it is cut on the right, and the title says so.
export function lanesWidth(lanes, room) {
  const most = room * 0.4, lane = Math.max(NARROWEST, Math.min(LANE, most / lanes));
  return { lane, w: Math.min(lanes * lane, Math.max(most, LANE)), cut: lanes * lane > most + 1 };
}

// One row's piece of the graph: lines from the row above to the node, from the node to
// the row below, and those going past. One path per colour.
function graphCell(row, commit, g, c) {
  const x = (lane) => (lane + 0.5) * g.lane, strokes = new Map();
  const ink = (lane) => c.lanes[lane % c.lanes.length];
  const pen = (lane) => { if (!strokes.has(ink(lane))) strokes.set(ink(lane), PathBuilder.stroke(1.5)); return strokes.get(ink(lane)); };
  for (const l of row.through) pen(l).move_to(x(l), 0).line_to(x(l), ROW);
  for (const l of row.into) pen(l).move_to(x(l), 0).cubic_bezier_to(x(row.lane), MID, x(l), MID * 0.7, x(row.lane), MID * 0.3);
  for (const l of row.out) pen(l).move_to(x(row.lane), MID).cubic_bezier_to(x(l), ROW, x(row.lane), ROW - MID * 0.3, x(l), ROW - MID * 0.7);
  const merge = commit.parents.length > 1, size = Math.min(commit.refs.head ? 11 : 9, Math.max(5, g.lane)), own = ink(row.lane);
  const node = div().absolute().left(x(row.lane) - size / 2).top(MID - size / 2).w(size).h(size)
    .when(commit.parents.length > 0, (e) => e.rounded(size / 2)) // a root is square
    .border(2).border_color(commit.refs.head ? c.accent : own).bg(merge || commit.refs.head ? c.frame : own);
  return div().relative().flex_none().w(g.w).h(ROW).overflow_hidden()
    .children([...strokes].map(([color, path]) => globalThis.window.paint_path(path.build(), color).absolute().left(0).top(0).w(g.w).h(ROW)))
    .child(node);
}

function names(commit, stash, most, c) {
  const { refs } = commit, out = [];
  if (refs.head) out.push([refs.branch ?? "HEAD", c.accent, true]);
  for (const b of refs.branches) if (b !== refs.branch) out.push([b, c.branch]);
  for (const g of refs.tags) out.push([`◆ ${g}`, c.tag]);
  for (const r of refs.remotes) out.push([r, c.remote]);
  if (stash) out.push([stash, c.stash]);
  for (const o of refs.other) out.push([o.replace(/^refs\//, ""), c.muted]);
  return [...out.slice(0, most).map(([text, ink, full]) => label(text, ink, c, full)), ...(out.length > most ? [cell(`+${out.length - most}`, c.muted)] : [])];
}

// index 0 is the "uncommitted changes" row when there are any (work: how many).
export function treeView(rect, { repo, work, sel, on, thick, scroll, pick, toggleAll }, c) {
  const size = inside(rect), g = lanesWidth(repo.lanes, size.w), before = work ? 1 : 0;
  // Rows are drawn after this returns, when the repository may have loaded something else.
  const { commits, graph } = repo, n = commits.length;
  const stashOf = new Map(repo.stashes.map((s) => [s.hash, s.name]));
  const row = (i) => {
    const commit = commits[i - before], base = line(`row-${i}`, i === sel, c);
    if (!commit) return base
      .child(div().relative().flex_none().w(g.w).h(ROW).child(div().absolute().left(g.lane / 2 - 4).top(MID - 4).w(9).h(9).rounded(5).border(1).border_color(c.unstaged)))
      .child(rest(`uncommitted: ${plural(work, "file")}`, c.unstaged)).child(cell("1 Changes", c.muted));
    return base.child(graphCell(graph[i - before], commit, g, c))
      .children(names(commit, stashOf.get(commit.hash), size.w > 800 ? 2 : 1, c))
      .child(rest(commit.subject, commit.refs.head ? c.strong : c.text))
      .when(size.w > 560, (e) => e.child(div().flex_none().w(110).truncate().text_color(c.muted).child(commit.author)))
      .child(div().flex_none().w(44).text_color(c.muted).child(age(commit.at)))
      .child(cell(commit.hash.slice(0, 7), c.muted));
  };
  const title = `Git tree   ${plural(n, "commit")}${repo.ended || !n ? "" : " loaded, more below"}${g.cut ? `   ${repo.lanes} lanes, cut on the right` : ""}`;
  return frame("git-tree", rect, { title, on, thick, right: [button("all", repo.all ? "a all branches" : "a this branch only", c.muted, c, toggleAll)] },
    n + before ? lines("tree-rows", size, { count: n + before, key: (i) => commits[i - before]?.hash ?? "work", row, scroll, pick })
      : empty(repo.error ?? (repo.loaded ? "No commit yet." : "Reading the history..."), c), c);
}
