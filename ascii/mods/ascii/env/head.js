// The environment's two permanent lines: where we are, and what is going on.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { age } from "./rows.js";
import { cell, rest, button } from "./frame.js";

const STATES = {
  conflicts: (s) => `CONFLICTS ${s.count}`, rebase: (s) => `REBASE${s.total ? ` ${s.step}/${s.total}` : ""}`, merge: () => "MERGE",
  "cherry-pick": () => "CHERRY-PICK", revert: () => "REVERT", bisect: () => "BISECT", detached: () => "DETACHED HEAD",
};
export const stateText = (s) => STATES[s.kind](s);

export function headView(rect, { repo, path, mode, right, showStates, onMode, onStates }, c) {
  const st = repo.status, head = repo.head;
  const branch = !st ? "" : st.detached ? "detached" : st.branch;
  const follows = !st?.upstream ? "" : st.gone ? `→ ${st.upstream} (gone)` : `→ ${st.upstream} ↑${st.ahead} ↓${st.behind}`;
  const tab = (id, name, key) => button(`mode-${id}`, `${key} ${name}`, mode === id ? c.accent : c.muted, c, (_e, cx) => onMode(id, cx));
  const counts = st ? [[st.conflicts.length, "in conflict", c.conflict], [st.staged.length, "staged", c.staged], [st.unstaged.length, "modified", c.unstaged],
    [st.untracked.length, "untracked", c.untracked], [repo.stashes.length, repo.stashes.length > 1 ? "stashes" : "stash", c.stash]].filter(([n]) => n) : [];
  const [first, ...others] = repo.states;
  const states = first && div().id("states").flex_none().px(6).bg(c.warn).text_color(c.frame)
    .on_click(onStates).child(showStates ? repo.states.map(stateText).join(" · ") : `${stateText(first)}${others.length ? ` +${others.length}` : ""}`);
  return v_flex().id("git-head").absolute().left(rect.x).top(rect.y).w(rect.w).h(rect.h).px(8).justify_center().gap(4).bg(c.glass).border(1).border_color(c.line).overflow_hidden()
    .child(h_flex().h(20).gap(12).items_center()
      .child(div().min_w(0).truncate().text_color(c.strong).child(path))
      .child(cell(branch, c.branch)).child(cell(follows, c.remote))
      .child(rest(head ? `HEAD ${head.hash.slice(0, 7)} · ${age(head.committed)}` : st ? "no commit yet" : "", c.muted))
      .children(right))
    .child(h_flex().h(20).gap(12).items_center()
      .child(tab("changes", "Changes", "1")).child(tab("tree", "Git tree", "2")).child(cell("│", c.muted))
      .child(h_flex().flex_1().min_w(0).overflow_hidden().gap(12).children(counts.length ? counts.map(([n, word, ink]) => cell(`${n} ${word}`, ink)) : [cell(st ? "nothing to commit" : "", c.muted)]))
      .children(states ? [states] : []));
}
