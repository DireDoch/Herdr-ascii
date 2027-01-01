// The Usage panel (role "usage"): what the agents in Herdr have used, read
// only from their own local logs (see usagedata.js). No network: a number we
// can't read locally says so instead of guessing.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, readTextFile, theme, home, settings, window, agents, spaces, panes, knownAgents, checking } from "herdr";
import { marker } from "./skins.js";
import * as U from "./usagedata.js";
import { PRICES, fmtUsd, costNote } from "./prices.js";
import { rule, panelMode, switchPanelMode, closePanel, forgetOverlay } from "./panels.js";
import { Scenery, inSight, sceneryButton, turnVisibility } from "./env/scenery.js";
import { place } from "./env/layout.js";
import { token } from "./env/keys.js";
import { CHAR, frame, cell, rest, empty, button } from "./env/frame.js";

const LIMIT = 7.5 * 1024 * 1024;
// Programs Herdr knows as agents but whose usage we don't read yet.
const UNREAD = "no local usage reader yet";
const SIDES = 20; // a frame's content: 8 at left, the scrollbar's room at right

// find/grep exit 1 when nothing matched: the output is still the answer.
async function grep([command, args]) {
  const r = await exec(command, args, { timeout: 30000 });
  return r.stdout ?? "";
}

export default class Usage extends View {
  init(_props, cx) {
    this.scenery = new Scenery(cx, () => inSight("usage"));
    this.data = null; this.loading = false; this.error = null; this.known = [];
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
    // herdr-app check: no repo, no logs; tests/check-roles.sh plugs fixtures in through demo().
    if (checking()) return this.demo?.(cx);
    this.refresh(cx);
    cx.timer.every(60000, (cx) => { if (window()?.active !== false) this.refresh(cx); });
    knownAgents().then((list) => { this.known = list; cx.notify(); }).catch(() => {});
  }

  close() { this.scenery.close(); forgetOverlay("usage"); }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    const h = home();
    cx.spawn(async (cx) => {
      try {
        let days = 30, claudeText = await grep(U.claudeCommand(h, days));
        // exec keeps 8 MiB of output: on a heavy month fall back to a week.
        if (claudeText.length > LIMIT) { days = 7; claudeText = await grep(U.claudeCommand(h, days)); }
        const [codexText, liveText, planText, limitsText] = await Promise.all([
          grep(U.codexCommand(h, 30)).catch(() => ""),
          grep(U.claudeSessionsCommand(h)).catch(() => ""),
          grep(U.claudePlanCommand(h)).catch(() => ""),
          readTextFile(U.claudeLimitsPath(h)).catch(() => null),
        ]);
        const claude = U.claudeRecords(claudeText);
        const codex = U.codexSessions(codexText);
        const codexLimits = codex.map((c) => c.limits).filter(Boolean).sort((a, b) => b.ts - a.ts)[0] ?? null;
        this.data = {
          days, claude, codex, codexLimits, at: Date.now(),
          live: U.claudeLive(liveText), plan: U.claudePlan(planText), claudeLimits: U.claudeLimits(limitsText),
        };
        this.error = null;
      } catch (e) { this.error = String(e?.message ?? e); }
      finally { this.loading = false; cx.notify(); }
    });
  }

  // A program's icon: tinted svg, else its own colours, else a text glyph.
  icon(program, c) {
    if (program?.icon) return (program.tint ? svg(program.icon).text_color(c.text) : image(program.icon)).size(14).flex_none();
    return div().flex_none().w(14).text_color(c.muted).child((program?.name ?? "?")[0]);
  }

  // [##########..........] 45%
  bar(frac, width, color, c) {
    const n = Math.max(0, Math.min(width, Math.round(frac * width)));
    return h_flex().flex_none().text_color(c.muted).child("[")
      .child(div().text_color(color).child("#".repeat(n))).child(".".repeat(width - n)).child("]");
  }

  render(cx) {
    const c = this.scenery.inks(), r = place(this.scenery.size), d = this.data;
    const how = (m) => button(`as-${m}`, m, panelMode() === m ? c.accent : c.muted, c, () => switchPanelMode("usage", m));
    const body = (id, rows) => v_flex().id(id).flex_1().min_h(0).gap(5).pl(8).pr(SIDES - 8).pb(8).overflow_y_scrollbar().children(rows);
    const error = this.error ? [div().whitespace_normal().text_color(c.bad).child(this.error)] : [];
    const { main, more } = d ? this.sections(d, r.list.w - 2 - SIDES, c) : { main: error.length ? [] : [empty("Reading local logs...", c)], more: [] };
    // No room for a second frame: everything in the first one.
    const list = body("usage-body", [...error, ...main, ...(r.detail ? [] : more)]);
    return div().id("usage-panel").relative().size_full().overflow_hidden().bg(c.ground).text_color(c.text).text_size(12).whitespace_nowrap()
      .font_family(settings().font_family ?? "JetBrains Mono") // a fixed-width one: bars are sized by counting letters
      .on_size_change((s, cx) => { this.scenery.resize(s); cx.notify(); })
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        const tok = token(e);
        if (tok === "escape") closePanel("usage");
        else if (tok === "r") this.refresh(cx);
        else if (tok === "v") { turnVisibility(); cx.notify(); }
        else return;
        cx.stop_propagation();
      })
      .child(this.scenery.stage)
      .child(v_flex().id("usage-head").absolute().left(r.head.x).top(r.head.y).w(r.head.w).h(r.head.h).px(8).justify_center().gap(4).bg(c.glass).border(1).border_color(c.line).overflow_hidden()
        .child(h_flex().h(20).gap(12).items_center().child(rest("Agent usage", c.strong))
          .child(button("refresh", this.loading ? "reading..." : "refresh", c.muted, c, (_e, cx) => this.refresh(cx)))
          .child(h_flex().flex_none().gap(4).child(how("overlay")).child(cell("|", c.muted)).child(how("tab")))
          .child(button("close", "close", c.muted, c, () => closePanel("usage"))))
        .child(h_flex().h(20).items_center().child(rest(d ? `local logs · last ${d.days}d · updated ${new Date(d.at).toTimeString().slice(0, 5)}` : "local logs", c.muted))))
      .child(frame("usage-main", r.list, { title: r.detail ? "Limits and tokens" : "Usage", thick: !r.clear }, list, c))
      .children(r.detail ? [frame("usage-more", r.detail, { title: "Agents and models", thick: !r.clear }, body("usage-more-body", more), c)] : [])
      .child(h_flex().absolute().left(r.keys.x).top(r.keys.y).w(r.keys.w).h(r.keys.h).pl(8).gap(8).items_center().bg(c.glass).text_size(11)
        .child(rest("r refresh   Esc close", c.muted)).child(sceneryButton(c)));
  }

  // What the frames hold, as rows. width: the main frame's, for its bars.
  sections(d, width, c) {
    const live = agents();
    const spaceList = spaces().map((sp) => {
      const tabs = new Set(sp.tabs.map((x) => x.id));
      return { id: sp.id, name: sp.name, folders: [sp.folder, ...panes().filter((p) => tabs.has(p.tab)).map((p) => p.cwd)].filter(Boolean) };
    });
    const sum = U.summarize({ claude: d.claude, codex: d.codex, spaces: spaceList });
    const tok = (x) => U.fmt(x.total);
    // Dollars are always an estimate at API list price (prices.js), never a bill.
    const usd = (x) => x.usd || !x.unpriced ? fmtUsd(x.usd) : "price unknown";
    const est = (x) => `~${usd(x)}`;
    const detail = (x) => `in ${U.fmt(x.input)}  out ${U.fmt(x.output)}  cache r ${U.fmt(x.cacheRead)} w ${U.fmt(x.cacheWrite)}`;
    const programOf = (key) => live.find((a) => a.program?.key === key)?.program ?? this.known.find((k) => k.key === key) ?? { key, name: key, icon: `icons/${key}.svg`, tint: true };
    const section = (label) => rule(label, { dim: c.line }, c.accent);
    const note = (text) => div().pl(22).text_color(c.muted).whitespace_normal().child(text);
    // A bar takes what the rest of its row leaves.
    const fit = (others) => Math.max(6, Math.min(24, Math.floor((width - others) / CHAR) - 2));
    const limitRow = (label, frac, color, said, end) => h_flex().gap(8).pl(22)
      .child(div().w(28).flex_none().text_color(c.muted).child(label))
      .child(this.bar(frac, fit(256), color, c))
      .child(div().w(88).flex_none().text_color(color === c.muted ? c.muted : c.text).child(`${Math.round(frac * 100)}% ${said}`))
      .child(rest(end, c.muted));
    const used = (w, old = false) => limitRow(w.label, w.used / 100, old ? c.muted : w.used >= 90 ? c.bad : w.used >= 70 ? c.warn : c.good, "used", w.resetsAt ? `resets ${U.until(w.resetsAt)}` : "");
    const program = (p, plan, tier) => h_flex().gap(8).items_center().child(this.icon(p, c)).child(cell(p.key === "codex" ? "Codex" : "Claude Code", c.text))
      .child(div().min_w(0).truncate().text_color(c.muted).child(plan)).children(tier ? [rest(`tier ${tier}`, c.muted)] : []);

    // -- subscriptions / limits
    const subs = [section("subscriptions & limits"), program(programOf("claude"), d.plan?.plan ? `plan: ${d.plan.plan}` : "plan: unknown", d.plan?.tier)];
    // Real figures from the statusLine cache while fresh; else the estimate, labelled.
    const lim = U.limitsView({ limits: d.claudeLimits, block: sum.block });
    const real = lim.source === "real";
    for (const w of lim.windows) subs.push(used(w, !real));
    if (lim.windows.length) subs.push(note(real ? `real · statusLine, ${U.ago(d.claudeLimits.ts)} ago` : `last known, ${U.ago(d.claudeLimits.ts)} ago (stale)`));
    if (lim.spend) {
      const sp = lim.spend;
      subs.push(used({ ...sp, label: "$" }, !real), note(`spend limit${sp.usedUsd != null && sp.limitUsd != null ? ` ${fmtUsd(sp.usedUsd)} of ${fmtUsd(sp.limitUsd)}${sp.period ? " " + sp.period : ""}` : ""} (gateway estimate)`));
    }
    if (lim.resetSince.length) subs.push(note(`${lim.resetSince.join(", ")} reset since the last reading`));
    if (lim.state === "absent") subs.push(note("5h / weekly %: Claude Code writes them nowhere; only a statusLine sees them. Enable ascii/tools/statusline-usage.mjs (README) for the real ones. Estimate below."));
    else if (lim.state === "stale") subs.push(note(`statusLine reading older than ${U.LIMITS_FRESH_MS / 60000} min (no Claude Code reply since): estimate below.`));
    // The estimate only when there are no fresh real figures to lead with.
    if (!real && sum.block) {
      const b = sum.block, clock = (ms) => new Date(ms).toTimeString().slice(0, 5);
      subs.push(limitRow("5h", b.ofPeak, c.accent, "of peak", `ends in ${U.until(b.end)}`),
        note(`est. block ${clock(b.start)}-${clock(b.end)} · ${tok(b.totals)} tok vs your busiest ${U.fmt(b.peak)}`));
    } else if (!real) subs.push(note("no 5h block running (no Claude reply in the last 5h)"));
    subs.push(program(programOf("codex"), d.codexLimits?.plan ? `plan: ${d.codexLimits.plan}` : d.codex.length ? "plan: unknown" : "no sessions in ~/.codex/sessions"));
    if (d.codexLimits?.windows.length) subs.push(...d.codexLimits.windows.map((w) => used(w)), note(`from its log, ${U.ago(d.codexLimits.ts)} ago`));
    // Every other agent Herdr can start: honest about what we can't read.
    const others = this.known.filter((k) => k.key !== "claude" && k.key !== "codex");
    if (others.length) subs.push(h_flex().gap(10).flex_wrap().children(others.map((k) => h_flex().id(`known-${k.key}`).gap(4).items_center().text_color(k.installed ? c.text : c.muted)
      .child(this.icon(k, c)).child(k.name))).child(cell(`· ${UNREAD}`, c.muted)));

    // -- totals
    const period = (label, x, ink) => h_flex().flex_none().gap(4).child(cell(label, c.muted)).child(cell(tok(x), ink)).child(cell(est(x), c.muted));
    const totals = h_flex().flex_wrap().gap_x(14).gap_y(5)
      .child(period("today", sum.today, c.accent))
      .child(period("7d", sum.week, c.text))
      .child(period(`${d.days}d`, sum.month, c.text))
      .child(h_flex().flex_none().gap(4).child(cell("14d", c.muted)).child(cell(`|${U.spark(sum.days)}|`, c.accent)));
    const costLines = [
      note(`7d: ${detail(sum.week)}`),
      note(`$ = ${costNote(d.plan)}. Prices from platform.claude.com pricing, table dated ${PRICES.asOf} (ascii/mods/ascii/prices.js).`),
    ];
    if (sum.month.unpriced) costLines.push(note(`${U.fmt(sum.month.unpriced)} tok (${d.days}d) from models with no price in the table: price unknown, not in the $.`));

    // -- by space
    const maxSpace = Math.max(1, ...sum.bySpace.map((x) => x.totals.total));
    const numbers = (x) => [div().w(48).flex_none().child(tok(x)), div().w(102).flex_none().text_color(c.muted).child(est(x))];
    const bySpace = sum.bySpace.slice(0, 12).map((x) => v_flex().id(`space-${x.key}`)
      .child(h_flex().gap(8).child(rest(x.space?.name ?? "outside open spaces", x.space ? c.text : c.muted))
        .child(this.bar(x.totals.total / maxSpace, fit(304), c.accent, c)).children(numbers(x.totals)))
      .child(note(detail(x.totals))));

    // -- agents in Herdr now
    const claudeAgents = live.filter((a) => a.program?.key === "claude" || a.app === "claude-code").map((a) => ({ address: a.address, cwd: panes().find((p) => p.pane === a.pane)?.cwd ?? null }));
    const sessions = U.matchSessions(claudeAgents, d.live);
    const agentRows = live.map((a) => {
      const sess = sessions.get(a.address);
      const ctx = sess ? U.sessionContext(d.claude, sess.session) : null;
      const spent = sess ? sum.bySession.find((x) => x.key === sess.session) : null;
      return v_flex().id(`agent-${a.address}`)
        .child(h_flex().gap(8).items_center()
          .child(marker(a.status, `u-${a.address}`))
          .child(this.icon(a.program, c))
          .child(div().max_w(130).min_w(0).truncate().child(a.program?.name ?? a.title))
          .child(rest(`${a.space_name} / ${a.tab_name}`, c.muted)))
        .child(!sess ? note(a.program?.key === "codex" ? "codex: see totals (sessions aren't tied to panes)" : a.program?.key === "claude" ? "no live session file matched this folder" : UNREAD)
          : h_flex().pl(22).gap(8).child(rest(`${sess.exact ? "" : "~ "}${sess.name ?? sess.session.slice(0, 8)}`, c.muted))
            .children(spent ? [cell(`${tok(spent.totals)} tok ${est(spent.totals)}`, c.text)] : []).children(ctx ? [cell(`ctx ${U.fmt(ctx.tokens)}`, c.text)] : []));
    });

    // -- by model
    const byModel = sum.byModel.slice(0, 8).map((x) => v_flex().id(`model-${x.key}`)
      .child(h_flex().gap(8).child(rest(x.key, c.text)).children(numbers(x.totals)))
      .child(note(`${x.totals.replies} replies`)));

    return {
      main: [...subs, section("tokens & est. cost"), totals, ...costLines,
        section("by space (7d)"), ...(bySpace.length ? bySpace : [note("no usage in the last 7 days")])],
      more: [section(`agents in herdr (${live.length})`), ...(agentRows.length ? agentRows : [note("no agents running")]),
        section("by model (7d)"), ...byModel,
        div().pt(4).text_size(11).text_color(c.muted).whitespace_normal()
          .child("Read locally from ~/.claude/projects, ~/.claude/sessions, ~/.codex/sessions. Tokens include prompt-cache reads, which dominate. ~$ is an API-list-price estimate, not what you are billed. Percent-of-peak compares with your own busiest 5h block, not a quota.")],
    };
  }
}
