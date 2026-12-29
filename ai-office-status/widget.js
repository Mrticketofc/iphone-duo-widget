// GETIN AI Office status: the office's public health check (the last 48 checks as windows), and its public counts: agents working by department, and Sales reach-outs. Two plates open Claude Code, to talk to the MacBook or the Mac Studio.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const { ink, gray, muted, accent, t, second, round, root } = system({ ground: "#000000", well: "#1A1A1A", ink: "#FFFFFF", gray: "#FFFFFFB3", accent: "#FF281B", muted: "#FFFFFF8C" });

const HEALTH = "https://ai-office.getin.xyz/health", ACTIVITY = "https://ai-office.getin.xyz/api/public/activity", OFFICE = "https://ai-office.getin.xyz/overview";
// Where a tap on a Mac goes in the Claude app: its own running session once its id stands here, until then a new Claude Code task.
const TALK = "https://claude.ai/code/", SESSION = { laptop: "new", desktop: "new" };
// The office can report when each Mac last had Claude Code ready: computers: {macbook: ms, studio: ms}. Later than this, it is offline.
const READY = 10 * 60000;
const EVERY = 15, OLD = 2 * EVERY * 60000, KEEP = 48, GAP = 0.3, FAIL = "#FF281BB3", PLATE = "#262626", LIVE = "#30D158";
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const stamp = (ms, ctx) => new Intl.DateTimeFormat(ctx.locale, ctx.now - ms > 6 * 86400000 ? { month: "short", day: "numeric", timeZone: ctx.timeZone } : { weekday: "short", hour: "numeric", minute: "2-digit", hour12: ctx.units?.hours === 12, timeZone: ctx.timeZone }).format(new Date(ms));
const took = ms => (ms < 1000 ? Math.max(1, Math.round(ms)) + " ms" : (ms / 1000).toFixed(1) + " s");
const dbWord = (c, short) => (c.db === true ? "Database up" : c.db === false ? "Database down" : short ? "No report" : "No health report");
const whole = v => (typeof v === "number" && isFinite(v) && v > 0 ? Math.round(v) : 0);
const actWord = a => (!a.on ? "Idle" : a.working ? a.working + " working" : "Manager busy");
const gridH = (cols, n, w) => { const cell = w / (cols + (cols - 1) * GAP), rows = Math.ceil(n / cols); return Math.ceil(rows * cell + (rows - 1) * cell * GAP); };
// One window for each past check, the oldest first: white when it was up, red when it failed, faint when it is still to come.
const windows = (log, cols, n, w) => {
  const shown = log.slice(-n), bad = shown.filter(v => !v).length;
  const o = { data: Array.from({ length: n }, (_, i) => (i < shown.length ? (shown[i] ? 1 : FAIL) : 0)), columns: cols, gap: GAP, shape: "rounded", color: ink, empty: { color: ink, opacity: 0.15 }, width: w, height: gridH(cols, n, w), label: !shown.length ? "No checks yet" : bad ? "Some recent checks failed" : "All recent checks passed" };
  if (shown.length) o.today = shown.length - 1;
  return Dots(o);
};
const brand = b => (b && typeof b === "object" ? { sent: whole(b.firstSent), target: whole(b.target), replies: whole(b.repliesReceived), pending: whole(b.pendingApproval), failed: whole(b.failed) } : null);
const depWord = d => [d.working ? d.working + " working" : null, d.queued ? d.queued + " queued" : null, d.managers ? "Manager busy" : null].filter(Boolean).slice(0, 2).join(" \u00B7 ") || "Idle";
const sentWord = b => (b ? b.sent + " of " + b.target : "\u2014");
const row = (label, value, h, o = {}) => HStack({ height: h, spacing: 8, ...LEFT }, second(label, 15), Spacer({ minLength: 0 }), t(value, 15, "semibold", o));
// The model queue's recent requests (the last 50), added up for the slots of 1 machine.
const machine = (rows, from, to) => rows.filter(r => r && r.slot >= from && r.slot <= to).reduce((m, r) => ({ served: m.served + whole(r.served), failed: m.failed + whole(r.failed) }), { served: 0, failed: 0 });
// on: true when the computer answers now, false when it does not, null when the office does not say.
const machWord = (m, on) => (on === false ? "Offline" : !m ? (on ? "Online" : "\u2014") : m.served + m.failed === 0 ? (on ? "Online \u00B7 idle" : "No recent requests") : m.served + " served" + (m.failed ? " \u00B7 " + m.failed + " failed" : ""));
const machRow = (name, m, h, on = null) => row(name, machWord(m, on), h, on === false || !m || m.served + m.failed === 0 ? { color: muted } : m.failed ? { color: accent } : {});
const lamp = (on, name) => Icon("circle", on ? { style: "fill", font: 11, color: LIVE, label: name + " live" } : { font: 11, color: gray, label: name + " offline" });
// A plate for each Mac, with its state in words: a tap opens Claude Code, where the person speaks the task and follows the output.
const plate = (icon, name, h, z, on, tight) => Link(TALK + SESSION[icon], HStack({ spacing: tight ? 6 : 8, height: h, padding: { horizontal: tight ? 8 : 12 }, background: PLATE, cornerRadius: 12, maxWidth: "infinity" }, Icon(icon, { font: 17, color: gray }),
  VStack({ align: "leading", spacing: 0, ...LEFT }, t(name, z, "semibold", { ...LEFT, minScale: 0.9 }), HStack({ spacing: 4, height: 16, ...LEFT }, on == null ? null : lamp(on, name), t(on ? "Live" : on === false ? "Offline" : "No signal", 13, "regular", { color: on ? LIVE : gray, ...LEFT })))));
const plates = (h, z, across, on = {}) => (across ? HStack : VStack)({ spacing: 8, maxWidth: "infinity" }, plate("laptop", "MacBook", h, z, on.book, !across), plate("desktop", "Mac Studio", h, z, on.desk, !across));
const seen = (ms, now) => (typeof ms === "number" && ms > 0 ? now - ms < READY : null);
// The first emails sent, on the day's goal.
const meter = (b, w) => ZStack({ align: "leading", width: w, height: 6, clip: "capsule" }, Rectangle({ fill: { color: ink, opacity: 0.15 }, width: w, height: 6 }), Rectangle({ fill: ink, width: b && b.sent > 0 && b.target > 0 ? Math.max(6, Math.min(1, b.sent / b.target) * w) : 0, height: 6 }));
// Copy this line, and read values only by it: ctx.settings can be missing.
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
// The agents view: every agent by name, the ones at work first, then by who ran last. [name, department, 2 working | 1 queued | 0 idle, last run in ms or 0].
const agentRows = list => [...list].sort((x, y) => y[2] - x[2] || y[3] - x[3] || (x[0] < y[0] ? -1 : 1)).slice(0, 40);
const agentRow = (g, h) => Link(OFFICE, HStack({ height: h, spacing: 8, maxWidth: "infinity" },
  VStack({ align: "leading", spacing: 2, ...LEFT }, t(g[0], 15, "semibold", LEFT), second(g[1], 13, { color: muted, ...LEFT })),
  g[2] === 2 ? t("Working", 15, "semibold") : g[2] === 1 ? second("Queued", 15) : g[3] ? VStack({ align: "trailing", spacing: 2 }, Text({ date: g[3], style: "relative" }, { font: 13, color: gray, lineLimit: 1, fixedSize: true }), second("since last run", 13, { color: muted })) : second("No run seen", 13, { color: muted })));

widget = {
  layout: 2,
  settings: {
    option: { title: "Show", type: "list", choices: ["Overview", "Agents"], default: "Overview" },
  },
  initialState: { cur: null, act: null, log: [], lastDown: 0 },
  refreshMinutes: EVERY,
  async load(ctx) {
    const s = ctx.state, t0 = Date.now();
    const r = await fetch(HEALTH);
    const ms = Date.now() - t0;
    // A 503 is the office saying that it is down, and still carries the report. Any other refusal is a fault of the request.
    if (!r.ok && r.status < 500) throw new Error("HTTP " + r.status + " for the health check: " + (await r.text()).slice(0, 200));
    let b = null;
    try { b = await r.json(); } catch {}
    const shaped = !!b && typeof b === "object" && typeof b.status === "string";
    if (r.ok && !shaped) throw new Error("the health check gave another shape");
    const up = r.ok && b.status === "ok", db = shaped ? (b.database === "up" ? true : b.database === "down" ? false : null) : null;
    const prev = s.cur;
    s.cur = { up, db, at: ctx.now, ms: isFinite(ms) && ms >= 0 ? ms : null, since: prev && prev.up === up ? prev.since : ctx.now };
    s.log = [...(Array.isArray(s.log) ? s.log : []), up ? 1 : 0].slice(-KEEP);
    if (!up) s.lastDown = ctx.now;
    // How much the agents are doing, in counts alone. The office's state never waits on it.
    let act = null;
    try { const a = await fetch(ACTIVITY), j = a.ok ? await a.json() : null; if (j && typeof j === "object" && (j.status === "active" || j.status === "idle")) act = { on: j.status === "active", working: whole(j.working), queued: whole(j.queued), managers: whole(j.managers),
        // The office's total, broken down by department: name -> [working, queued, managers answering].
        by: Object.fromEntries((Array.isArray(j.departments) ? j.departments : []).filter(d => d && typeof d.name === "string" && d.name).slice(0, 12).map(d => [d.name.slice(0, 24), [whole(d.working), whole(d.queued), whole(d.managers)]])),
        getin: brand(j.outreach && j.outreach.getin), po: brand(j.outreach && j.outreach.pplonly),
        // Slots 1 to 4 run on the Mac Studio, 5 on the gaming PC, 6 on the MacBook Air.
        inf: j.inference && Array.isArray(j.inference.bySlot) ? { mac: machine(j.inference.bySlot, 1, 4), pc: machine(j.inference.bySlot, 5, 5), air: machine(j.inference.bySlot, 6, 6),
          pcOn: typeof j.inference.pc === "boolean" ? j.inference.pc : null, airOn: typeof j.inference.air === "boolean" ? j.inference.air : null } : null,
        // Each agent: name, department, state, last run.
        agents: Array.isArray(j.agents) ? j.agents.filter(g => g && typeof g.name === "string" && g.name).slice(0, 60).map(g => [g.name.slice(0, 28), typeof g.department === "string" ? g.department.slice(0, 24) : "", g.status === "working" ? 2 : g.status === "queued" ? 1 : 0, whole(g.lastAt)]) : null,
        macs: j.computers && typeof j.computers === "object" ? { book: seen(j.computers.macbook, ctx.now), desk: seen(j.computers.studio, ctx.now) } : null,
        attn: typeof j.attention === "number" ? whole(j.attention) : null }; } catch {}
    s.act = act;
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
  },
  render(ctx) {
    const f = ctx.family, s = ctx.state, c = s.cur, small = f === "small", W = ctx.width - 40, H = ctx.height - 40;
    const log = Array.isArray(s.log) ? s.log : [], fails = log.filter(v => !v).length;
    const stale = !!c && ctx.now - c.at > OLD, tone = c && !c.up ? accent : ink;
    const a = c && c.up && s.act ? s.act : null;
    // How the office does overall: how many of its agents ran in the last 24 hours, or run now. It stands beside Up from large on.
    const all = a && Array.isArray(a.agents) ? a.agents : [], day = all.filter(g => g[2] > 0 || (g[3] && ctx.now - g[3] < 86400000)).length;
    const pulse = all.length && (f === "large" || f === "extraLarge" || f === "extraWide") ? t(day + " of " + all.length + " agents ran in 24 h", 13, "regular", { color: muted }) : null;
    const hero = HStack({ spacing: 6, height: small ? 22 : 34, ...LEFT },
      t(c ? (c.up ? "Up" : "Down") : ctx.loadError ? "No reading" : "Checking", small ? 17 : c ? 28 : 20, "bold", { color: tone, accentable: true }),
      c ? Icon(c.up ? "check-circle" : "warning-circle", { style: "fill", font: small ? 17 : 20, color: tone }) : null, pulse ? Spacer({ minLength: 8 }) : null, pulse);
    const age = (font = 13) => Text({ date: c.at, style: "relative" }, { font, color: muted, lineLimit: 1, height: font === 13 ? 16 : 18, ...LEFT });
    // The office itself runs on the Mac Studio, so its own check says whether that Mac is on. The other 2 report to the office.
    const fresh = !!c && ctx.now - c.at <= OLD, on = { mac: fresh ? c.up : null, air: fresh && a && a.inf ? a.inf.airOn : null, pc: fresh && a && a.inf ? a.inf.pcOn : null };
    // The plates: each Mac's own report of Claude Code, else for the Mac Studio the office's answer.
    on.book = fresh && a && a.macs ? a.macs.book : null;
    on.desk = fresh && a && a.macs && a.macs.desk != null ? a.macs.desk : on.mac;
    const db = second(a && c.db !== false ? actWord(a) : c ? dbWord(c, small) : "No check yet", 15, { height: 18, ...LEFT });
    const sf = f === "medium" ? 13 : 15, sh = sf === 13 ? 16 : 18;
    const deps = a && a.by && typeof a.by === "object" ? Object.entries(a.by).map(([name, v]) => ({ name, working: whole(v[0]), queued: whole(v[1]), managers: whole(v[2]) })) : [], sent = a && (a.getin || a.po) ? (a.getin ? a.getin.sent : 0) + (a.po ? a.po.sent : 0) : null;
    const since = !c ? t("Since", sf, "regular", { height: sh, hidden: true, ...LEFT }) : stale ? age(sf) : t("Since " + stamp(c.since, ctx), sf, "regular", { color: muted, height: sh, ...LEFT });
    const again = round("arrow-clockwise", "Refresh", "refresh", null, { frameAlign: "trailing" });
    const open = Link(OFFICE, HStack({ height: 32, spacing: 6 }, second("AI Office", 15), Icon("arrow-square-out", { font: 17, color: gray })));
    const head = small ? HStack({ height: 32, spacing: 4, ...LEFT }, second("AI Office", 15, LEFT), again)
      : HStack({ height: 32, spacing: 8, ...LEFT }, open, Spacer({ minLength: 0 }), f === "extraWide" ? null : again);
    const col = { align: "leading", spacing: 0 };
    if (!small && f !== "extraWide" && settingsOf(ctx).option === "Agents") {
      const list = a && Array.isArray(a.agents) ? agentRows(a.agents) : [], busy = list.filter(g => g[2] === 2).length, n = f === "medium" ? 2 : f === "large" ? 6 : 10;
      const title = t(!c ? "Agents" : !c.up ? "Office down" : busy ? "Agents \u00B7 " + busy + " working" : "Agents \u00B7 idle", 17, "semibold", { color: tone, minScale: 0.8, ...LEFT });
      const body = list.length ? List({ id: "agents", spacing: 0 }, Header({ height: 32, padding: { trailing: 32 } }, title), list.map(g => agentRow(g, Math.floor((H - 32) / n))))
        : VStack({ ...col, ...FULL }, HStack({ height: 32, ...LEFT }, title), Spacer({ minLength: 0 }), second(!c ? "No check yet" : !c.up ? "No agent list while it is down" : "No agent list yet", 15, LEFT), Spacer({ minLength: 0 }));
      return ZStack({ ...root, align: "topTrailing" }, body, again);
    }
    // Small: the office's state in the head, then the 2 Macs. Medium: the Macs fill the right side, the last 12 checks stand in 1 line.
    if (small) return VStack({ ...root, ...col }, HStack({ height: 32, spacing: 4, ...LEFT }, VStack({ align: "leading", spacing: 0, ...LEFT }, second("AI Office", 13, { height: 16, ...LEFT }),
      stale ? age(13) : t(c ? (c.up ? "Up" : "Down") : ctx.loadError ? "No reading" : "Checking", 13, "bold", { color: tone, height: 16, accentable: true, ...LEFT }))), Spacer({ minLength: 0 }), plates(39, 13, false, on));
    if (f === "medium") { const lw = W - 16 - 148; return VStack({ ...root, ...col }, head,
      HStack({ align: "top", spacing: 16, height: H - 32, ...LEFT }, VStack({ ...col, width: lw, height: H - 32 }, hero, db, Spacer({ height: 4 }), sent === null || stale ? since : t(count(sent, "reach-out"), 13, "regular", { color: muted, height: 16, ...LEFT }), Spacer({ minLength: 0 }), windows(log, 12, 12, lw)),
        VStack({ width: 148, height: H - 32 }, plates(Math.floor((H - 40) / 2), 13, false, on)))); }
    const base = [
      ["Database", c ? (c.db === true ? "Up" : c.db === false ? "Down" : "Unknown") : "\u2014", c && c.db === false ? { color: accent } : {}],
      ["Response", c && c.ms != null ? took(c.ms) : "\u2014", {}],
      ["Failed checks", log.length ? fails + " of " + log.length : "\u2014", fails ? { color: accent } : {}],
      ["Last outage", s.lastDown ? stamp(s.lastDown, ctx) : "None seen", {}],
    ];
    const facts = a ? [["Agents", actWord(a), {}], ["Queued", String(a.queued), {}], ["Managers answering", String(a.managers), {}], ...base] : base;
    const caption = (n, font, h) => second(log.length >= n ? "Last " + n + " checks" : count(log.length, "check") + " so far", font, { color: font === 13 ? muted : gray, height: h, ...LEFT });
    const attnRow = h => (stale ? HStack({ height: h, spacing: 8, ...LEFT }, second("Last check", 15), Spacer({ minLength: 0 }), Text({ date: c.at, style: "relative" }, { font: 15, color: muted, lineLimit: 1, fixedSize: true }))
      : row("Need attention", a && a.attn != null ? count(a.attn, "agent") : "\u2014", h, a && a.attn ? {} : { color: muted }));
    if (f === "extraWide") {
      const cw = Math.floor((W - 32) / 2);
      return HStack({ ...root, align: "top", spacing: 32 },
        VStack({ ...col, width: cw, maxHeight: "infinity" }, head, hero, Spacer({ height: 4 }), since, Spacer({ minLength: 12 }), (deps.length ? [...deps.sort((x, y) => y.working - x.working || (x.name < y.name ? -1 : 1)).slice(0, 4).map(d => [d.name, depWord(d), d.working ? {} : { color: muted }]), ["GETIN reach-outs", sentWord(a.getin), {}], ["People Only reach-outs", sentWord(a.po), {}]] : facts.slice(0, a ? 6 : 4)).map(([k, v, o]) => row(k, v, 36, o))),
        VStack({ ...col, width: cw, maxHeight: "infinity" }, HStack({ height: 32, spacing: 8, ...LEFT }, caption(KEEP, 15, 32), again), windows(log, 12, KEEP, cw), Spacer({ minLength: 8 }), a ? [attnRow(24), machRow("Mac Studio", a.inf && a.inf.mac, 24, on.mac), machRow("Gaming PC", a.inf && a.inf.pc, 24, on.pc)] : null, Spacer({ minLength: 8 }), plates(44, 15, true, on)));
    }
    if (deps.length) {
      // With departments: the windows shrink to 2 lines, then each department's agents, the first emails of the last 24 hours on their goal, and the 2 Macs.
      const xl = f === "extraLarge", cw = Math.floor((W - 16) / 2);
      const shown = [...deps].sort((x, y) => y.working - x.working || y.queued - x.queued || (x.name < y.name ? -1 : 1)).slice(0, xl ? 10 : 8);
      const reach = [["GETIN reach-outs", sentWord(a.getin), a.getin], ["People Only reach-outs", sentWord(a.po), a.po]];
      const cell = d => HStack({ height: 24, spacing: 8, width: cw }, second(d.name, 15, LEFT), t(String(d.working), 15, "semibold", { color: d.working ? ink : muted, monospacedDigit: true }));
      const pairs = []; for (let i = 0; i < shown.length; i += 2) pairs.push(HStack({ height: 24, spacing: 16, ...LEFT }, cell(shown[i]), shown[i + 1] ? cell(shown[i + 1]) : Spacer({ width: cw })));
      const label = s => second(s, 13, { color: muted, height: 20, ...LEFT });
      // A name too long for half the width gets a whole line: then the 5 busiest departments stand 1 to a row, all at 1 size.
      const lines = shown.length <= 5 || shown.some(d => d.name.length > 12);
      // Large has less height: its rows stand closer, so that each bar keeps a gap to the next row and reads with its own line.
      const lh = xl ? 24 : 22;
      const sends = reach.map(([k, v, b]) => VStack({ spacing: 0 }, row(xl ? k.split(" reach")[0] + " first emails" : k, v, lh), meter(b, W),
        xl ? second(b ? count(b.replies, "reply", "replies") + " \u00B7 " + b.failed + " failed \u00B7 " + b.pending + " to approve" : "No counts yet", 13, { color: muted, height: 18, ...LEFT }) : Spacer({ height: 6 })));
      // Who works right now, by name, as many as the line holds: the rest as a count.
      const busy = all.filter(g => g[2] === 2).map(g => g[0]), fit = []; for (const nm of busy) if ((fit.join(", ") + nm).length <= 20 || !fit.length) fit.push(nm); else break;
      const who = busy.length ? fit.join(", ") + (busy.length > fit.length ? " +" + (busy.length - fit.length) : "") : a.working ? a.working + " working" : a.queued ? a.queued + " queued" : "Nobody";
      const inf = a.inf, macs = [machRow("Mac Studio", inf && inf.mac, lh, on.mac), machRow("Gaming PC", inf && inf.pc, lh, on.pc)];
      // Large: the agents in 1 line, who needs attention, the first emails, the 2 machines' requests. Extra large adds each department, the replies, and the MacBook Air.
      if (!xl) return VStack({ ...root, ...col }, head, hero, Spacer({ height: 8 }), windows(log, 24, KEEP, W), Spacer({ minLength: 8 }),
        row("Working now", who, lh, busy.length ? {} : { color: muted }), attnRow(lh), sends, macs, Spacer({ minLength: 8 }), plates(44, 15, true, on));
      return VStack({ ...root, ...col }, head, hero, Spacer({ height: 4 }), since, Spacer({ height: 12 }), windows(log, 24, KEEP, W), Spacer({ minLength: 6 }),
        lines ? null : label("Departments"), lines ? shown.slice(0, 5).map(d => row(d.name, depWord(d), 24, d.working ? {} : { color: muted })) : pairs.slice(0, 4), attnRow(24), sends,
        label("Model requests, last 50"), macs, on.air === false ? row("MacBook Air", "Model runner off", 24, { color: muted }) : machRow("MacBook Air", inf && inf.air, 24, on.air), Spacer({ minLength: 6 }), plates(44, 15, true, on));
    }
    // Large: the windows in 2 lines, 3 facts under them. Extra large: the windows grow, and the last outage joins the facts. The 2 Macs stand last.
    const xl = f === "extraLarge", cols = xl ? (a ? 12 : 8) : 24, list = xl ? facts : a ? [facts[0], facts[1], facts[3]] : facts.slice(0, 3);
    const rh = Math.min(36, Math.floor((H - 32 - 34 - 4 - 18 - 16 - gridH(cols, KEEP, W) - 6 - 16 - 12 - 52) / list.length));
    return VStack({ ...root, ...col }, head, hero, Spacer({ height: 4 }), since, Spacer({ height: 16 }), windows(log, cols, KEEP, W), Spacer({ height: 6 }), caption(KEEP, 13, 16), Spacer({ minLength: 12 }), list.map(([k, v, o]) => row(k, v, rh, o)), Spacer({ minLength: 8 }), plates(44, 15, true, on));
  },
  extraWide: ctx => widget.render(ctx),
  leftOut: { small: ["refresh"] },
  lockScreen: {
    circular: ctx => { const c = ctx.state.cur; return VStack({ spacing: 2 }, Icon("buildings", { font: 17, label: "AI Office" }), Text(c ? (c.up ? "Up" : "Down") : "\u2014", { font: 15, weight: "bold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const c = ctx.state.cur; return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text("AI Office", { font: 15, weight: "semibold", lineLimit: 1 }), Text(c ? (c.up ? "Up" : "Down") : "No check yet", { font: 15, lineLimit: 1 }), Text(c ? (c.up && ctx.state.act ? actWord(ctx.state.act) : dbWord(c)) : "Health check", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const c = ctx.state.cur; return Text(c ? (c.up ? "AI Office up" : "AI Office down") : "AI Office: no check yet"); },
  },
};
