// UB3 admin: Dex, Users and Security panels. Reads from the backend /admin-api (admins only).
import { auth } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const API = "https://ub3-pay-backend.onrender.com/admin-api";
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (n) => "$" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const int = (n) => Number(n || 0).toLocaleString();
const when = (t) => (t ? new Date(t).toLocaleString() : "-");
const LABEL = { signin_failed: "Failed sign-in", signin_ok: "Sign-in", bruteforce: "Brute-force attempt", vpn_blocked: "Blocked (VPN)", vpn_detected: "VPN detected", rate_limited: "Rate limited", blocked_ip: "Blocked IP", blocked_address: "Blocked wallet address", new_country_login: "Login from new country", admin_denied: "Admin access denied" };

async function call(path, opts) {
  const u = auth.currentUser;
  if (!u) throw new Error("Not signed in");
  const res = await fetch(API + path, Object.assign({ headers: { Authorization: "Bearer " + (await u.getIdToken()), "Content-Type": "application/json" } }, opts || {}));
  let data = {};
  try { data = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok) {
    const err = new Error(data.error === "not_admin" ? "This account is not an app admin. Sign in with the admin email used in UB3 Pay." : res.status === 401 ? "The server did not accept this login. The website and the app must use the same Firebase project." : "Could not load (" + res.status + ")");
    throw err;
  }
  return data;
}

const tile = (label, value, sub) => `<div class="glass" style="padding:16px;min-width:150px;flex:1"><div style="color:var(--silver-dim);font-size:12.5px">${esc(label)}</div><div style="font-size:24px;font-weight:700;margin-top:4px">${esc(value)}</div>${sub ? `<div style="color:var(--silver-dim);font-size:12px;margin-top:2px">${esc(sub)}</div>` : ""}</div>`;
const row = (cells) => `<tr>${cells.map((c) => `<td style="padding:8px 10px;border-bottom:1px solid var(--surface-border,rgba(255,255,255,.08));font-size:13px;vertical-align:top">${c}</td>`).join("")}</tr>`;
const table = (head, rows, empty) => rows.length ? `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr>${head.map((h) => `<th style="text-align:left;padding:8px 10px;font-size:12px;color:var(--silver-dim)">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : `<p style="color:var(--silver-dim);font-size:13.5px">${esc(empty)}</p>`;
const h3 = (t) => `<h3 style="margin:26px 0 10px;font-size:16px">${esc(t)}</h3>`;
const bars = (obj, key) => {
  const keys = Object.keys(obj).sort();
  if (!keys.length) return `<p style="color:var(--silver-dim);font-size:13.5px">No data in this period.</p>`;
  const max = Math.max.apply(null, keys.map((k) => obj[k][key] || 0)) || 1;
  return `<div style="display:flex;align-items:flex-end;gap:6px;height:120px;overflow-x:auto">${keys.map((k) => `<div title="${esc(k)}: ${esc(key === "volumeUsd" ? usd(obj[k][key]) : obj[k][key])}" style="flex:1;min-width:22px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%"><div style="width:100%;height:${Math.max(3, Math.round(((obj[k][key] || 0) / max) * 100))}%;background:var(--grad-primary,#38bdf8);border-radius:4px 4px 0 0"></div><div style="font-size:10px;color:var(--silver-dim);margin-top:4px">${esc(k.slice(5))}</div></div>`).join("")}</div>`;
};
const msg = (el, e) => { el.innerHTML = `<p style="color:#f87171;font-size:14px">${esc(e.message)}</p>`; };

async function renderDex(el, days) {
  el.innerHTML = `<p style="color:var(--silver-dim)">Loading...</p>`;
  try {
    const d = await call("/dex?days=" + days);
    const chains = Object.keys(d.byChain).sort();
    el.innerHTML = `<div style="margin-bottom:14px">${[1, 7, 30, 90].map((n) => `<button class="btn ${n === days ? "btn-primary" : "btn-ghost"}" data-days="${n}" style="margin-right:8px;padding:6px 14px">${n === 1 ? "24h" : n + " days"}</button>`).join("")}</div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">${tile("Volume", usd(d.volumeUsd))}${tile("Trades", int(d.trades))}${tile("Active traders", int(d.traders))}${tile("Fees earned", usd(d.feesUsd))}</div>
      ${h3("Volume per day")}${bars(d.byDay, "volumeUsd")}
      ${h3("By chain")}${table(["Chain", "Trades", "Volume"], chains.map((c) => row([esc(c), int(d.byChain[c].trades), usd(d.byChain[c].volumeUsd)])), "No trades in this period.")}
      ${h3("Top tokens")}${table(["Token", "Chain", "Trades", "Volume"], d.topTokens.map((t) => row([esc(t.symbol), esc(t.chain), int(t.trades), usd(t.volumeUsd)])), "No trades in this period.")}
      ${h3("Top traders")}${table(["User ID", "Trades", "Volume"], d.topTraders.map((t) => row([esc(t.uid), int(t.trades), usd(t.volumeUsd)])), "No trades in this period.")}
      ${h3("Trades that need a check")}${table(["When", "Chain", "Detail"], d.incidents.map((i) => row([when(i.createdAt), esc(i.chain || i.stage || ""), esc(i.error || "")])), "None. Good.")}`;
    el.querySelectorAll("[data-days]").forEach((b) => b.addEventListener("click", () => renderDex(el, parseInt(b.dataset.days, 10))));
  } catch (e) { msg(el, e); }
}

async function renderUsers(el) {
  el.innerHTML = `<p style="color:var(--silver-dim)">Loading...</p>`;
  try {
    const u = await call("/users");
    const s = u.signins7d || { ok: 0, failed: 0, byDay: {} };
    const tot = (s.ok + s.failed) || 1;
    el.innerHTML = `<div style="display:flex;gap:12px;flex-wrap:wrap">${tile("Total users", int(u.total))}${tile("Email verified", int(u.verified), int(u.unverified) + " not verified")}${tile("New (7 days)", int(u.new7), int(u.new30) + " in 30 days")}${tile("Active (7 days)", int(u.active7), int(u.active30) + " in 30 days")}${tile("BVN verified", u.bvnVerified == null ? "-" : int(u.bvnVerified))}${tile("Disabled", int(u.disabled))}</div>
      ${h3("Sign-ins, last 7 days")}
      <div style="display:flex;gap:12px;flex-wrap:wrap">${tile("Authorised", int(s.ok), Math.round((s.ok / tot) * 100) + "%")}${tile("Unauthorised (failed)", int(s.failed), Math.round((s.failed / tot) * 100) + "%")}</div>
      <p style="color:var(--silver-dim);font-size:12.5px;margin-top:8px">Counts begin from when the new app version is in users' hands.</p>
      ${h3("Newest users")}${table(["Email", "Joined", "Last sign-in", "Verified"], u.recent.map((r) => row([esc(r.email), when(r.created), when(r.lastSignIn), r.verified ? "Yes" : "No"])), "No users.")}`;
  } catch (e) { msg(el, e); }
}

async function renderSecurity(el) {
  el.innerHTML = `<p style="color:var(--silver-dim)">Loading...</p>`;
  try {
    const d = await call("/security?days=7");
    const c = d.counts || {};
    const keys = ["bruteforce", "signin_failed", "vpn_blocked", "blocked_address", "blocked_ip", "rate_limited", "new_country_login", "admin_denied"];
    el.innerHTML = `<p style="font-size:13.5px;color:var(--silver-dim);margin-bottom:12px">Last 7 days. VPN blocking is <b style="color:var(--white)">${d.vpnBlocking ? "ON" : "OFF"}</b>.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap">${keys.map((k) => tile(LABEL[k], int(c[k] || 0))).join("")}</div>
      ${h3("Recent events")}${table(["When", "What", "Level", "IP / country", "Detail"], d.events.map((e) => row([when(e.at), esc(LABEL[e.type] || e.type), esc(e.severity || ""), esc((e.ip || "") + (e.country ? " (" + e.country + ")" : "")), esc([e.emailMasked, e.detail, e.path, e.code].filter(Boolean).join(" | "))])), "Nothing blocked yet.")}
      ${h3("Block an IP or wallet address")}
      <form id="blk-form" style="display:flex;gap:8px;flex-wrap:wrap"><input id="blk-val" placeholder="IP or wallet address" style="flex:2;min-width:220px;padding:10px;border-radius:8px"><input id="blk-why" placeholder="Reason (optional)" style="flex:1;min-width:140px;padding:10px;border-radius:8px"><button class="btn btn-primary" type="submit">Block</button></form>
      <p id="blk-status" style="font-size:13px;color:var(--silver-dim);margin-top:6px"></p>
      ${h3("Blocklist")}${table(["Blocked", "Reason", "Since", ""], d.blocklist.map((b) => row([esc(b.id), esc(b.reason || ""), when(b.at), `<button class="btn btn-ghost" data-unblock="${esc(b.id)}" style="padding:4px 12px">Unblock</button>`])), "Nothing blocked.")}`;
    const st = el.querySelector("#blk-status");
    el.querySelector("#blk-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      try { await call("/block", { method: "POST", body: JSON.stringify({ value: el.querySelector("#blk-val").value, reason: el.querySelector("#blk-why").value }) }); renderSecurity(el); } catch (e) { st.textContent = "Could not block: check the value."; }
    });
    el.querySelectorAll("[data-unblock]").forEach((b) => b.addEventListener("click", async () => { try { await call("/unblock", { method: "POST", body: JSON.stringify({ value: b.dataset.unblock }) }); renderSecurity(el); } catch (e) { /* ignore */ } }));
  } catch (e) { msg(el, e); }
}

const PANELS = [
  { id: "ub3-dex", label: "Dex trading", render: (el) => renderDex(el, 7) },
  { id: "ub3-users", label: "Users", render: renderUsers },
  { id: "ub3-security", label: "Security", render: renderSecurity },
];

function mount() {
  const first = document.querySelector(".dash-nav-item");
  const firstPanel = document.querySelector(".dash-panel");
  if (!first || !firstPanel || document.querySelector('[data-panel="ub3-dex"]')) return;
  const nav = first.parentElement;
  const holder = firstPanel.parentElement;
  const allNav = () => Array.from(document.querySelectorAll(".dash-nav-item"));
  const allPanels = () => Array.from(document.querySelectorAll(".dash-panel"));
  const mine = new Set(PANELS.map((p) => p.id));

  PANELS.forEach((p) => {
    const sec = document.createElement("section");
    sec.className = "dash-panel";
    sec.setAttribute("data-panel", p.id);
    sec.style.display = "none";
    sec.innerHTML = `<h2 style="margin-bottom:16px">${esc(p.label)}</h2><div class="ub3-body"></div>`;
    holder.appendChild(sec);
    const btn = first.cloneNode(true);
    btn.classList.remove("active");
    btn.setAttribute("data-panel", p.id);
    btn.removeAttribute("id");
    btn.textContent = p.label;
    nav.appendChild(btn);
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      allNav().forEach((n) => n.classList.toggle("active", n === btn));
      allPanels().forEach((s) => {
        const on = s === sec;
        s.classList.toggle("active", on);
        s.removeAttribute("hidden");
        s.style.display = on ? "block" : "none";
      });
      p.render(sec.querySelector(".ub3-body"));
    });
  });
  // When one of the original items is clicked, hide ours.
  allNav().filter((n) => !mine.has(n.getAttribute("data-panel"))).forEach((n) => n.addEventListener("click", () => {
    allPanels().forEach((s) => { if (mine.has(s.getAttribute("data-panel"))) { s.classList.remove("active"); s.style.display = "none"; } else s.style.display = ""; });
  }));
}

onAuthStateChanged(auth, (user) => {
  if (!user) return;
  let tries = 0;
  const t = setInterval(() => {
    tries += 1;
    const shell = document.getElementById("dash-shell");
    if (shell && shell.style.display !== "none" && document.querySelector(".dash-nav-item")) { clearInterval(t); mount(); }
    else if (tries > 60) clearInterval(t);
  }, 300);
});
