// The Usage panel (role "usage"): what the agents in Herdr have used, read
// only from their own local logs (see usagedata.js). No network: a number we
// can't read locally says so instead of guessing.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, readTextFile, theme, home, settings, window, agents, spaces, panes, knownAgents, checking } from "herdr";
import { skin, marker } from "./skins.js";
import * as U from "./usagedata.js";
import { PRICES, fmtUsd, costNote } from "./prices.js";
import { scene, header, rule, button, ink, modeSwitch, closePanel, forgetOverlay } from "./panels.js";

const CHAR = 7.8, LIMIT = 7.5 * 1024 * 1024;
// Programs Herdr knows as agents but whose usage we don't read yet.
const UNREAD = "no local usage reader yet";

// find/grep exit 1 when nothing matched: the output is still the answer.
async function grep([command, args]) {
  const r = await exec(command, args, { timeout: 30000 });
  return r.stdout ?? "";
}

export default class Usage extends View {
  init(_props, cx) {
    this.cols = 90; this.data = null; this.loading = false; this.error = null; this.known = [];
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
    // herdr-app check: no repo, no logs; tests/check-roles.sh plugs fixtures in through demo().
    if (checking()) return this.demo?.(cx);
    this.refresh(cx);
    cx.timer.every(60000, (cx) => { if (window()?.active !== false) this.refresh(cx); });
    knownAgents().then((list) => { this.known = list; cx.notify(); }).catch(() => {});
  }

  close() { forgetOverlay("usage"); }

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
  icon(program, t) {
    if (program?.icon) return (program.tint ? svg(program.icon).text_color(t.foreground) : image(program.icon)).size(14).flex_none();
    return div().flex_none().w(14).text_color(t.dim).child((program?.name ?? "?")[0]);
  }

  // [##########..........] 45%
  bar(frac, width, color, t) {
    const n = Math.max(0, Math.min(width, Math.round(frac * width)));
    return h_flex().flex_none().text_color(t.dim).child("[")
      .child(div().text_color(color).child("#".repeat(n))).child(".".repeat(width - n)).child("]");
  }

  render(cx) {
    const t = theme(), s = skin(), zoom = settings().zoom ?? 1;
    const right = [button("refresh", this.loading ? "..." : "r", (_e, cx) => this.refresh(cx), t), modeSwitch("usage", t), button("close", "x", () => closePanel("usage"), t)];
    const d = this.data;
    const root = v_flex().id("usage-panel").size_full().p(10).gap(6).bg(t.background).text_color(t.foreground).text_size(13)
      .font_family(settings().ui_font ?? settings().font_family ?? "JetBrains Mono").whitespace_nowrap()
      .border(1).border_color(t.border)
      .on_size_change((size, cx) => { const c = Math.max(20, Math.floor(size.width / zoom / CHAR) - 3); if (c !== this.cols) { this.cols = c; cx.notify(); } })
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") closePanel("usage");
        else if (e.key === "r") this.refresh(cx);
        else return;
        cx.stop_propagation();
      })
      .child(scene(this.cols, 7, t))
      .child(header("agent usage", d ? `local logs · last ${d.days}d · updated ${new Date(d.at).toTimeString().slice(0, 5)}` : "reading local logs...", right, t))
      .when(Boolean(this.error), (el) => el.child(div().text_color(ink("conflict", t)).child(`  ${this.error}`)));
    if (!d) return root;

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
    const limitRow = (w, source, dim = false) => h_flex().gap(8).pl(22)
      .child(div().w(28).flex_none().text_color(t.muted).child(w.label))
      .child(this.bar(w.used / 100, 24, dim ? t.dim : w.used >= 90 ? ink("removed", t) : w.used >= 70 ? t.blocked : ink("added", t), t))
      .child(div().w(70).flex_none().text_color(dim ? t.dim : t.foreground).child(`${Math.round(w.used)}% used`))
      .child(div().flex_none().text_color(t.dim).child(w.resetsAt ? `resets ${U.until(w.resetsAt)}` : ""))
      .child(div().flex_none().text_color(t.dim).child(source));
    const note = (text) => div().pl(22).text_color(t.dim).whitespace_normal().child(text);

    // -- subscriptions / limits
    const claudeProgram = programOf("claude");
    const subs = [rule("subscriptions & limits", t)];
    subs.push(h_flex().gap(8).items_center().child(this.icon(claudeProgram, t)).child(div().text_color(t.foreground).child("Claude Code"))
      .child(div().text_color(t.muted).child(d.plan?.plan ? `plan: ${d.plan.plan}` : "plan: unknown"))
      .when(Boolean(d.plan?.tier), (el) => el.child(div().text_color(t.dim).child(`tier ${d.plan.tier}`))));
    // Real figures from the statusLine cache while fresh; else the estimate, labelled.
    const lim = U.limitsView({ limits: d.claudeLimits, block: sum.block });
    const real = lim.source === "real";
    for (const w of lim.windows) subs.push(limitRow(w, real ? `real · statusLine, ${U.ago(d.claudeLimits.ts)} ago` : `last known, ${U.ago(d.claudeLimits.ts)} ago (stale)`, !real));
    if (lim.spend) {
      const sp = lim.spend;
      subs.push(limitRow({ ...sp, label: "$" }, `spend limit${sp.usedUsd != null && sp.limitUsd != null ? ` ${fmtUsd(sp.usedUsd)} of ${fmtUsd(sp.limitUsd)}${sp.period ? " " + sp.period : ""}` : ""} (gateway estimate)`, !real));
    }
    if (lim.resetSince.length) subs.push(note(`${lim.resetSince.join(", ")} reset since the last reading`));
    if (lim.state === "absent") subs.push(note("5h / weekly %: Claude Code writes them nowhere; only a statusLine sees them. Enable ascii/tools/statusline-usage.mjs (README) for the real ones. Estimate below."));
    else if (lim.state === "stale") subs.push(note(`statusLine reading older than ${U.LIMITS_FRESH_MS / 60000} min (no Claude Code reply since): estimate below.`));
    // The estimate only when there are no fresh real figures to lead with.
    if (!real && sum.block) {
      const b = sum.block;
      subs.push(h_flex().gap(8).pl(22)
        .child(div().w(28).flex_none().text_color(t.muted).child("5h"))
        .child(this.bar(b.ofPeak, 24, t.accent, t))
        .child(div().w(70).flex_none().child(`${Math.round(b.ofPeak * 100)}% of peak`))
        .child(div().flex_none().text_color(t.dim).child(`est. block ${new Date(b.start).toTimeString().slice(0, 5)}-${new Date(b.end).toTimeString().slice(0, 5)}, ends in ${U.until(b.end)} · ${tok(b.totals)} tok vs your busiest ${U.fmt(b.peak)}`)));
    } else if (!real) subs.push(note("no 5h block running (no Claude reply in the last 5h)"));
    const codexProgram = programOf("codex");
    subs.push(h_flex().gap(8).items_center().child(this.icon(codexProgram, t)).child(div().text_color(t.foreground).child("Codex"))
      .child(div().text_color(t.muted).child(d.codexLimits?.plan ? `plan: ${d.codexLimits.plan}` : d.codex.length ? "plan: unknown" : "no sessions in ~/.codex/sessions")));
    if (d.codexLimits) for (const w of d.codexLimits.windows) subs.push(limitRow(w, `from its log, ${U.ago(d.codexLimits.ts)} ago`));
    // Every other agent Herdr can start: honest about what we can't read.
    const others = this.known.filter((k) => k.key !== "claude" && k.key !== "codex");
    if (others.length) subs.push(h_flex().gap(10).flex_wrap().children(others.map((k) => h_flex().id(`known-${k.key}`).gap(4).items_center().text_color(k.installed ? t.muted : t.dim)
      .child(this.icon(k, t)).child(k.name))).child(div().text_color(t.dim).child(`· ${UNREAD}`)));

    // -- totals
    const period = (label, x, strong) => h_flex().gap(4).child(div().text_color(t.dim).child(label))
      .child(div().text_color(strong ? ink("bold", t) : t.foreground).child(tok(x)))
      .child(div().text_color(t.muted).child(est(x)));
    const totals = h_flex().gap(14).flex_none()
      .child(period("today", sum.today, true))
      .child(period("7d", sum.week))
      .child(period(`${d.days}d`, sum.month))
      .child(h_flex().gap(4).child(div().text_color(t.dim).child("14d")).child(div().text_color(t.accent).child(`|${U.spark(sum.days)}|`)))
      .child(div().text_color(t.dim).child(detail(sum.week)));
    const costLines = [
      note(`$ = ${costNote(d.plan)}. Prices from platform.claude.com pricing, table dated ${PRICES.asOf} (ascii/mods/ascii/prices.js).`),
    ];
    if (sum.month.unpriced) costLines.push(note(`${U.fmt(sum.month.unpriced)} tok (${d.days}d) from models with no price in the table: price unknown, not in the $.`));

    // -- by space
    const maxSpace = Math.max(1, ...sum.bySpace.map((x) => x.totals.total));
    const bySpace = sum.bySpace.slice(0, 12).map((x) => h_flex().id(`space-${x.key}`).gap(8)
      .child(div().w(160).flex_none().truncate().text_color(x.space ? t.foreground : t.dim).child(x.space?.name ?? "outside open spaces"))
      .child(this.bar(x.totals.total / maxSpace, 20, t.accent, t))
      .child(div().w(56).flex_none().child(tok(x.totals)))
      .child(div().w(96).flex_none().text_color(t.muted).child(est(x.totals)))
      .child(div().text_color(t.dim).child(detail(x.totals))));

    // -- agents in Herdr now
    const claudeAgents = live.filter((a) => a.program?.key === "claude" || a.app === "claude-code").map((a) => ({ address: a.address, cwd: panes().find((p) => p.pane === a.pane)?.cwd ?? null }));
    const sessions = U.matchSessions(claudeAgents, d.live);
    const agentRows = live.map((a) => {
      const sess = sessions.get(a.address);
      const ctx = sess ? U.sessionContext(d.claude, sess.session) : null;
      const used = sess ? sum.bySession.find((x) => x.key === sess.session) : null;
      return h_flex().id(`agent-${a.address}`).gap(8).items_center()
        .child(marker(a.status, `u-${a.address}`))
        .child(this.icon(a.program, t))
        .child(div().w(110).flex_none().truncate().child(a.program?.name ?? a.title))
        .child(div().w(150).flex_none().truncate().text_color(t.dim).child(`${a.space_name} / ${a.tab_name}`))
        .child(div().flex_1().min_w(0).truncate().text_color(sess ? t.muted : t.dim).child(
          sess ? `${sess.exact ? "" : "~ "}${sess.name ?? sess.session.slice(0, 8)}  ${used ? `${tok(used.totals)} tok ${est(used.totals)}` : ""}  ${ctx ? `ctx ${U.fmt(ctx.tokens)}` : ""}`
            : a.program?.key === "codex" ? "codex: see totals (sessions aren't tied to panes)" : (a.program?.key === "claude" ? "no live session file matched this folder" : UNREAD)));
    });

    // -- by model
    const byModel = sum.byModel.slice(0, 8).map((x) => h_flex().id(`model-${x.key}`).gap(8)
      .child(div().w(200).flex_none().truncate().text_color(t.muted).child(x.key))
      .child(div().w(56).flex_none().child(tok(x.totals)))
      .child(div().w(96).flex_none().text_color(x.totals.unpriced ? t.dim : t.muted).child(est(x.totals)))
      .child(div().text_color(t.dim).child(`${x.totals.replies} replies`)));

    return root.child(v_flex().id("usage-body").flex_1().min_h(0).gap(5).overflow_y_scrollbar()
      .children(subs)
      .child(rule("tokens & est. cost", t)).child(totals).children(costLines)
      .child(rule("by space (7d)", t)).children(bySpace.length ? bySpace : [note("no usage in the last 7 days")])
      .child(rule(`agents in herdr (${live.length})`, t)).children(agentRows.length ? agentRows : [note("no agents running")])
      .child(rule("by model (7d)", t)).children(byModel)
      .child(div().pt(4).text_size(11).text_color(t.dim).whitespace_normal()
        .child(`Read locally from ~/.claude/projects, ~/.claude/sessions, ~/.codex/sessions. Tokens include prompt-cache reads, which dominate. ~$ is an API-list-price estimate, not what you are billed. Percent-of-peak compares with your own busiest 5h block, not a quota. r refresh · Esc close`)));
  }
}
