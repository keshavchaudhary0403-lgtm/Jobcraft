/* Jobcraft side panel: shows the job in the active tab and sends it to Jobcraft's Add job page. */
/** Where jobs are sent. (For local testing, change this to "http://localhost:3000".) */
const BASE = "https://jobcraft-sooty.vercel.app";
const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let current = { tabId: null, url: "", job: null };

const ICON = {
  doc: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>',
  lock: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  check: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  tick: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
  ext: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
  refresh: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/></svg>',
  person: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  people: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 20a6.5 6.5 0 0 0-3-5.5"/></svg>',
  cap: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/></svg>',
  bag: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
  badge: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M8 17a4 4 0 0 1 8 0"/></svg>',
  pen: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

function siteIcon(site) {
  if (site === "LinkedIn") return '<span class="chip-ico ico-li">in</span>';
  if (site === "Naukri") return '<span class="chip-ico ico-nk">N</span>';
  if (site === "Indeed") return '<span class="chip-ico ico-id">i</span>';
  if (site === "Glassdoor") return '<span class="chip-ico ico-gd">G</span>';
  // other job sites: their first letter; a careers page: a page icon
  if (/^[A-Z][A-Za-z]+$/.test(site || "")) return `<span class="chip-ico ico-web">${esc(site[0])}</span>`;
  return `<span class="chip-ico ico-web">${ICON.doc.replace(/24/g, "18")}</span>`;
}

/** The recheck button: reads the page again. Sits next to the main button at the bottom. */
const recheck = (label = "Recheck") => `<button class="btn btn-soft2" id="refresh" title="Read this page again">${ICON.refresh}<span>${label}</span></button>`;
const recheckIcon = () => `<button class="btn btn-soft2 btn-square" id="refresh" title="Read this page again" aria-label="Read this page again">${ICON.refresh}</button>`;
const spin = (on) => document.getElementById("refresh")?.classList.toggle("spin", on);
function wireRecheck() {
  const b = document.getElementById("refresh");
  if (b) b.onclick = () => read(true);
}

function empty(icon, title, text, extra = "") {
  app.innerHTML = `<div class="card empty"><div class="big">${icon}</div><b>${esc(title)}</b><p>${text}</p>${extra}</div><div class="actions"><div class="row one">${recheck("Read this page again")}</div></div>`;
  wireRecheck();
}

function loading() {
  app.innerHTML = `<div class="card"><div class="head"><span class="chip-ico ico-web"></span><div class="head-text"><div class="skel" style="width:60%"></div><div class="skel" style="width:40%;margin-top:6px"></div></div></div>
    <div class="fields"><div class="skel" style="height:42px"></div><div class="skel" style="height:42px"></div><div class="skel" style="height:42px"></div></div></div>
    <div class="actions"><div class="row">${recheck()}<div class="skel" style="height:44px;border-radius:999px"></div></div></div>`;
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

async function read(force = false) {
  const tab = await activeTab();
  if (!tab) return;
  const url = tab.url || "";
  if (!force && current.tabId === tab.id && current.url === url && current.job) return;
  current = { tabId: tab.id, url, job: null };

  if (!/^https?:/.test(url)) {
    return empty(ICON.doc, "Open a job to send it", "Go to a job on LinkedIn, Naukri, Indeed, Glassdoor or any company careers page.", howTo());
  }
  const origin = new URL(url).origin;
  if ([BASE, "http://localhost:3000"].some((t) => url.startsWith(t))) {
    return empty(ICON.check, "You're in Jobcraft", "Switch to a job tab (LinkedIn, Naukri, Indeed, a careers page...) and it shows up here.");
  }
  const allowed = await chrome.permissions.contains({ origins: [origin + "/*"] });
  if (!allowed) {
    const host = new URL(url).hostname.replace(/^www\./, "");
    empty(ICON.lock, `Read jobs on ${host}?`, "Jobcraft reads a job page only to send it to you. Allow once for this site.",
      `<button class="btn btn-soft" id="allow" style="margin-top:14px">Allow on ${esc(host)}</button>`);
    document.getElementById("allow").onclick = async () => {
      const ok = await chrome.permissions.request({ origins: [origin + "/*"] });
      if (ok) read(true);
    };
    return;
  }

  loading();
  spin(true);
  let job = null;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: jobcraftExtract });
    job = res?.result || null;
  } catch {
    return empty(ICON.lock, "Can't read this page", "Chrome doesn't allow reading this page. Copy the description into Jobcraft instead.");
  }
  // ignore results from a tab the user already left
  const now = await activeTab();
  if (!now || now.id !== tab.id || now.url !== url) return;
  current.job = job;
  render(job);
}

function howTo() {
  return `<ol class="steps"><li><span>1</span>Open a job on LinkedIn, Naukri, Indeed or any job site</li><li><span>2</span>Check the details here</li><li><span>3</span>Send it - then click Analyse job in Jobcraft</li></ol>`;
}

/** Job stages as the panel says them ("Already applied"). */
const STAGE = { applied: "applied", interviewing: "interviewing", offer: "offered", rejected: "rejected", withdrawn: "withdrawn" };

/* ---------- Referral: one-click LinkedIn searches for people who could refer you at this company ---------- */
/** The user's colleges and past employers (from their latest referral finder in Jobcraft); filled by checkSaved. */
let network = null;
const people = (q, net) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}${net ? `&network=${encodeURIComponent('["F","S"]')}` : ""}`;
/** "Stanza Living Pvt. Ltd. (Delhi)" -> "Stanza Living" (what LinkedIn calls the company). */
const coName = (c) => String(c || "").replace(/\(.*?\)/g, "").replace(/\b(pvt|private|ltd|limited|llp|inc|india)\b\.?/gi, "").replace(/[,.\s]+$/, "").replace(/\s{2,}/g, " ").trim();

function referLinks(job) {
  const co = coName(job.company);
  if (!co) return "";
  const first = (s) => String(s).split(",")[0].trim();
  const rows = [
    { icon: ICON.people, label: "Your connections", sub: "1st and 2nd degree", href: people(co, true) },
    ...(network?.schools || []).map((s) => ({ icon: ICON.cap, label: `${first(s)} alumni`, sub: "Same college", href: people(`${first(s)} ${co}`) })),
    ...(network?.past || []).filter((p) => coName(p).toLowerCase() !== co.toLowerCase()).map((p) => ({ icon: ICON.bag, label: `Ex-${first(p)} colleagues`, sub: "Worked where you did", href: people(`${first(p)} ${co}`) })),
    { icon: ICON.badge, label: "Recruiters and HR", sub: "Talent acquisition", href: people(`${co} recruiter talent acquisition`) },
  ];
  return `<div class="desc-head"><b>Get a referral at <span class="co-name">${esc(co)}</span></b><span class="pill info">LinkedIn</span></div>
    <div class="people tight">${rows.map((r) => `<a class="person" href="${esc(r.href)}" target="_blank" rel="noreferrer"><span class="person-ico">${r.icon}</span><span class="person-text"><b>${esc(r.label)}</b><span>${esc(r.sub)}</span></span>${ICON.ext}</a>`).join("")}</div>
    ${network && !network.schools?.length && !network.past?.length ? `<div class="muted" style="margin-top:8px;font-size:12px">Run "Find referrers" on any job in Jobcraft once to add your college and ex-colleague searches here.</div>` : ""}`;
}

/* ---------- Outreach: write the connection note + message to the hiring team, right here ---------- */
function outreachCard(job) {
  const people = (job.contacts || []).slice(0, 3);
  const rows = people.length
    ? people.map((c, i) => `<div class="person"><span class="person-ico">${ICON.person}</span><a class="person-text" href="${esc(c.url)}" target="_blank" rel="noreferrer" style="color:inherit;text-decoration:none"><b>${esc(c.name)} ↗</b>${c.title ? `<span>${esc(c.title)}</span>` : ""}</a><button class="btn btn-soft out-go" data-i="${i}">Write</button></div>`).join("")
    : `<button class="btn btn-soft out-go" data-i="-1">${ICON.pen}<span>Write to hiring manager / recruiter</span></button>`;
  return `<div class="card" id="outreach">
    <div class="desc-head"><b>${people.length ? "Hiring team · write outreach" : "Write outreach"}</b><span class="pill info">Uses AI credit</span></div>
    <p class="muted" style="margin:0 0 10px">Connection note + message, ready to paste on LinkedIn.</p>
    <div class="people">${rows}</div>
    <div class="out-result"></div>
  </div>`;
}

/** Shows a written note + message (just written, or saved earlier for this job - no AI call). */
function showOutreach(o, person, saved) {
  const out = document.querySelector("#outreach .out-result");
  if (!out || !o?.connection_note) return;
  // the note has LinkedIn's 200-character cap (free accounts); the message is kept under 70 words
  const block = (title, text, limit, unit) => { const n = unit === "words" ? text.trim().split(/\s+/).length : text.length; return `<div style="margin-top:12px"><div class="desc-head"><b>${title}</b><span class="pill ${n > limit ? "warn" : "info"}">${n}/${limit} ${unit}</span></div>
    <div class="desc out-text">${esc(text)}</div><button class="btn btn-soft out-copy" style="margin-top:8px" data-text="${esc(text)}">${ICON.copy} Copy</button></div>`; };
  out.innerHTML = `${saved ? `<div class="note good" style="margin-top:12px">Already written for this job - no AI used. Press Write again only if you want a new version.</div>` : ""}
    ${person?.url ? `<a class="inline-link" style="display:inline-block;margin-top:12px" href="${esc(person.url)}" target="_blank" rel="noreferrer">Open ${esc(person.name)}'s profile ↗</a>` : ""}
    ${block("Connection note", o.connection_note, 200, "chars")}${block("Message", o.message, 70, "words")}
    <div class="muted" style="margin-top:8px;font-size:12px">Check every line is true before sending. Also saved in the job's Outreach tab.</div>`;
  for (const c of out.querySelectorAll(".out-copy")) c.onclick = async () => { await navigator.clipboard.writeText(c.dataset.text); c.innerHTML = `${ICON.tick} Copied`; setTimeout(() => (c.innerHTML = `${ICON.copy} Copy`), 1800); };
  // once written, the buttons become "Write again" (that one does use AI credit)
  for (const b of document.querySelectorAll("#outreach .out-go")) b.innerHTML = b.dataset.i === "-1" ? `${ICON.pen}<span>Write again</span>` : "Write again";
}

function wireOutreach(job) {
  for (const b of document.querySelectorAll("#outreach .out-go")) b.onclick = () => writeOutreach(job, Number(b.dataset.i), b);
}

/** The job's id in Jobcraft: the one already known for this page, else save it now (a duplicate's id is reused). */
async function jobId(job) {
  const r = known.get(current.url);
  if (r?.id) return r.id;
  const payload = { site: job.site, url: job.url, company: val("company"), role: val("role"), location: val("location"), jd: job.jd, website: job.website || "", logo: await logoData(job.logoUrl), contacts: job.contacts || [] };
  const res = await fetch(`${BASE}/api/jobs/save`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 && data.duplicate?.id) { known.set(current.url, { kind: "exists", ...data.duplicate }); return data.duplicate.id; }
  if (res.ok && data.id) { known.set(current.url, { kind: "saved", id: data.id, by: "link" }); return data.id; }
  throw new Error(res.status === 401 ? "login" : data.error || "save");
}

async function writeOutreach(job, i, btn) {
  const out = document.querySelector("#outreach .out-result");
  const person = i >= 0 ? (job.contacts || [])[i] : null;
  const all = document.querySelectorAll("#outreach .out-go");
  all.forEach((b) => (b.disabled = true));
  const label = btn.innerHTML;
  btn.textContent = "Writing...";
  out.querySelector(".out-err")?.remove();
  let ok = false;
  try {
    const id = await jobId(job);
    renderActions(job);
    const res = await fetch(`${BASE}/api/generate`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "outreach", applicationId: id, extra: person ? { contact: [person.name, person.title].filter(Boolean).join(", ") } : undefined }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.data) throw new Error(data.error || "AI");
    known.set(current.url, { ...(known.get(current.url) || {}), outreach: data.data });
    showOutreach(data.data, person);
    ok = true;
  } catch (e) {
    const msg = e.message === "login" ? `Log in to <a class="inline-link" href="${BASE}" target="_blank">Jobcraft</a> first, then try again.` : esc(e.message === "AI" || e.message === "save" ? "Couldn't write it right now. Try again in a moment." : e.message);
    out.insertAdjacentHTML("afterbegin", `<div class="note warn out-err" style="margin-top:10px">${msg}</div>`); // a saved version (if any) stays below
  }
  all.forEach((b) => (b.disabled = false));
  if (!ok) btn.innerHTML = label;
}

function render(job) {
  if (!job || (!job.jd && !job.role)) {
    empty(ICON.doc, "No job on this page", "Open a single job's page. Or highlight the job description, then press recheck below.", job?.isForm ? "" : howTo());
    if (job?.isForm) { app.insertAdjacentHTML("afterbegin", autofillCard()); wireAutofill(); }
    showApplied();
    return;
  }
  const status = job.words >= 80 ? `<span class="pill ok">✓ Found</span>` : job.words >= 30 ? `<span class="pill warn">Short</span>` : `<span class="pill bad">No description</span>`;
  const how = job.how === "selection" ? `<div class="note good">Using the text you highlighted.</div>`
    : job.how === "guess" ? `<div class="note">Best guess for this site. For an exact copy, highlight the description and press recheck.</div>` : "";
  // Only when the post names its hiring team (LinkedIn "Meet the hiring team") - saved with the job.
  const team = (job.contacts || []).length
    ? `<div class="card"><div class="desc-head"><b>Hiring team</b><span class="pill info">Saved with the job</span></div><div class="people">${job.contacts
        .map((c) => `<a class="person" href="${esc(c.url)}" target="_blank" rel="noreferrer"><span class="person-ico">${ICON.person}</span><span class="person-text"><b>${esc(c.name)}</b>${c.title ? `<span>${esc(c.title)}</span>` : ""}</span>${ICON.ext}</a>`)
        .join("")}</div></div>`
    : "";
  app.innerHTML = `
    ${job.isForm ? autofillCard() : ""}
    <div class="card">
      <div class="head">${job.logoUrl ? `<img class="co-logo" src="${esc(job.logoUrl)}" alt="" />` : siteIcon(job.site)}<div class="head-text"><b>${esc(job.site)}</b><span>${esc(job.url.replace(/^https?:\/\/(www\.)?/, ""))}</span></div>${status}</div>
      <div class="fields">
        <div><label>Company<i>*</i></label><input class="field" id="company" value="${esc(job.company)}" placeholder="Company name" /></div>
        <div><label>Role<i>*</i></label><input class="field" id="role" value="${esc(job.role)}" placeholder="Job title" /></div>
        <div><label>Location</label><input class="field" id="location" value="${esc(job.location)}" placeholder="City (optional)" /></div>
      </div>
    </div>
    ${job.closed ? `<div class="note warn"><b>This listing is closed.</b>&nbsp;The company no longer takes applications for it.</div>` : ""}
    ${job.company && job.words >= 30 ? outreachCard(job) : team}
    ${job.company ? `<div class="card" id="refer">${referLinks(job)}</div>` : ""}
    ${job.jd ? `<div class="card"><div class="desc-head"><b>Job description</b><span class="pill info">${job.words} words</span></div><div class="desc">${esc(job.jd).replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>").replace(/\*\*/g, "")}</div></div>` : ""}
    ${how}
    ${job.waiting && job.words < 30 ? `<div class="note warn">LinkedIn is still loading this job. Press Recheck in a moment.</div>` : job.words < 30 ? `<div class="note warn">Can't find the description? Highlight it on the page, then press Recheck.</div>` : ""}
    <div class="actions" id="actions"></div>`;
  renderActions(job);
  wireOutreach(job);
  if (job.isForm) wireAutofill();
  showApplied();
  if (!known.has(current.url)) checkSaved(job);
  else { const k = known.get(current.url); reportClosed(job, k); if (k?.outreach) showOutreach(k.outreach, null, true); }
}

/*
 * Whether this job is already in Jobcraft, remembered per job link:
 *   { kind: "saved" (just now) | "exists" (found by the check / a duplicate), id, by: "link" | "name", analysed }
 * Shown in the pinned bottom bar, right above the button - no scrolling needed.
 */
const known = new Map();

function renderActions(job) {
  const box = document.getElementById("actions");
  if (!box) return;
  const r = known.get(current.url);
  const base = BASE;
  const when = r?.created_at ? new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";
  const openBtn = (label) => r?.id ? `<a class="btn btn-primary" target="_blank" href="${base}/jobs/${esc(r.id)}">${label} ${ICON.ext}</a>` : "";
  const strip = (tone, icon, title, sub) => `<div class="strip ${tone}"><span class="strip-ico">${icon}</span><div><b>${title}</b><span>${sub}</span></div></div>`;
  let html;
  if (r?.kind === "saved") {
    html = strip("good", ICON.tick, "Saved to Jobcraft", "No AI has run - analyse it when you're ready.") + `<div class="row">${recheck()}${openBtn("Open in Jobcraft")}</div>`;
  } else if (r?.kind === "exists" && r.by === "link" && r.status && r.status !== "saved") {
    // already past "Saved": say so loudly, so the same job isn't applied to twice
    const at = r.status_at ? ` · ${new Date(r.status_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "";
    html = strip(r.status === "rejected" || r.status === "withdrawn" ? "warn" : "good", ICON.tick, `Already ${STAGE[r.status] || r.status}${at}`, `You're tracking this job in Jobcraft${when ? ` (saved ${when})` : ""}.`) + `<div class="row">${recheck()}${openBtn("Open in Jobcraft")}</div>`;
  } else if (r?.kind === "exists" && r.by === "link") {
    html = strip("good", ICON.tick, "Already in your Jobcraft", `${when ? `Saved ${when} · ` : ""}${r.analysed ? "analysed" : "not analysed yet"}`) + `<div class="row">${recheck()}${openBtn("Open in Jobcraft")}</div>`;
  } else if (r?.kind === "exists") {
    html = strip("warn", ICON.copy, r.status && r.status !== "saved" ? `Similar job already ${STAGE[r.status] || r.status}` : "Similar job already saved", `${esc(r.role)} at ${esc(r.company)}${r.location ? ` in ${esc(r.location)}` : ""} - same company, role${r.location ? " and city" : ""}.`) +
      `<div class="row three">${recheckIcon()}${openBtn("Open saved job")}<button class="btn btn-outline" id="send" data-force="1">Save anyway</button></div>`;
  } else {
    html = `<div class="row">${recheck()}<button class="btn btn-clay" id="send" ${job.words < 30 ? "disabled" : ""}>Save job ${ICON.arrow}</button></div>`;
  }
  box.innerHTML = html;
  wireRecheck();
  const b = document.getElementById("send");
  if (b) b.onclick = () => save(job, b.dataset.force === "1");
}

/** Ask Jobcraft whether this job is already saved (read-only). Quietly does nothing if it can't tell. */
async function checkSaved(job) {
  const url = current.url;
  try {
    const res = await fetch(`${BASE}/api/jobs/check`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: job.url, company: job.company, role: job.role, location: job.location }) });
    if (!res.ok) return;
    const { match, network: net } = await res.json();
    if (net) { network = net; const box = document.getElementById("refer"); if (box && current.job) box.innerHTML = referLinks(current.job); }
    if (match) { known.set(url, { kind: "exists", ...match }); reportClosed(job, match); if (current.url === url && match.outreach) showOutreach(match.outreach, null, true); }
    if (current.url === url && current.job) renderActions(current.job);
  } catch {}
}

const val = (id) => (document.getElementById(id)?.value || "").trim();

/** Save straight into Jobcraft (with the duplicate check). Falls back to opening Add job if that isn't possible. */
async function save(job, force) {
  const btn = document.getElementById("send");
  btn.disabled = true;
  btn.textContent = "Saving...";
  const logo = await logoData(job.logoUrl);
  const payload = { site: job.site, url: job.url, company: val("company"), role: val("role"), location: val("location"), jd: job.jd, website: job.website || "", logo, contacts: job.contacts || [] };
  const base = BASE;
  try {
    const res = await fetch(`${base}/api/jobs/save`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, force }) });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 && data.duplicate) {
      known.set(current.url, { kind: "exists", ...data.duplicate });
    } else if (res.ok && data.id) {
      known.set(current.url, { kind: "saved", id: data.id, by: "link" });
    } else if (res.status === 400) {
      btn.disabled = false;
      btn.innerHTML = `Save job ${ICON.arrow}`;
      document.getElementById("actions").insertAdjacentHTML("afterbegin", `<div class="note warn">${esc(data.error || "Check the details.")}</div>`);
      return;
    } else {
      return openAddJob(payload); // not logged in here, or something else - finish in Jobcraft
    }
  } catch {
    return openAddJob(payload);
  }
  renderActions(job);
}

/** The company logo the job page showed, as a small PNG (max 128px) - Jobcraft keeps its own copy. */
async function logoData(src) {
  if (!src) return "";
  try {
    const blob = await (await fetch(src)).blob();
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, 128 / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const out = await c.convertToBlob({ type: "image/png" });
    return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(out); });
  } catch {
    return "";
  }
}

/** Fallback: open Jobcraft's Add job page, filled in, to save it there. */
async function openAddJob(payload) {
  const tab = await chrome.tabs.create({ url: `${BASE}/jobs/new` });
  const listener = async (id, info) => {
    if (id !== tab.id || info.status !== "complete") return;
    chrome.tabs.onUpdated.removeListener(listener);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [JSON.stringify(payload)],
      func: (data) => {
        sessionStorage.setItem("jobcraft-import", data);
        window.dispatchEvent(new Event("jobcraft-import"));
      },
    }).catch(() => {});
  };
  chrome.tabs.onUpdated.addListener(listener);
}

// Follow the user: re-read when they switch tabs or open another job (LinkedIn changes the URL without reloading).
let timer = null;
const later = (ms = 900) => { clearTimeout(timer); timer = setTimeout(() => read(), ms); };
chrome.tabs.onActivated.addListener(() => later(150));
chrome.tabs.onUpdated.addListener((id, info, tab) => {
  if (!tab.active) return;
  if (info.url) later(1200);
  else if (info.status === "complete") later(600);
});
chrome.windows.onFocusChanged.addListener(() => later(200));

read(true);


/* ---------- Closed listing: tell Jobcraft, so the saved job shows "Listing closed" ---------- */
const closedSent = new Set();
function reportClosed(job, match) {
  if (!job?.closed || !match?.id || closedSent.has(match.id)) return;
  closedSent.add(match.id);
  fetch(`${BASE}/api/jobs/listings`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: match.id, closed: true }) }).catch(() => {});
}

/* ---------- Applied automatically (background.js saw the "application submitted" page) ---------- */
async function showApplied() {
  const { lastApplied: e } = await chrome.storage.session.get("lastApplied").catch(() => ({}));
  document.getElementById("applied")?.remove();
  if (!e || Date.now() - e.at > 15 * 60e3 || !current.url) return;
  let sameSite = false;
  try { sameSite = new URL(e.url).hostname === new URL(current.url).hostname; } catch {}
  if (!sameSite) return;
  let html = "";
  if (e.marked) html = `<div class="strip good" id="applied"><span class="strip-ico">${ICON.tick}</span><div><b>Marked as applied</b><span>${esc(e.marked.role)} at ${esc(e.marked.company)} - today. <a class="inline-link" target="_blank" href="${BASE}/jobs/${esc(e.marked.id)}">Open in Jobcraft</a></span></div></div>`;
  else if (e.already) html = `<div class="strip info" id="applied"><span class="strip-ico">${ICON.tick}</span><div><b>Application sent</b><span>${esc(e.already.role)} at ${esc(e.already.company)} was already tracked as ${esc(e.already.status)}.</span></div></div>`;
  else if (e.choices) html = `<div class="card" id="applied"><div class="desc-head"><b>You applied - which job was it?</b></div><div class="people">${e.choices.map((c) => `<button class="person pick" data-id="${esc(c.id)}"><span class="person-text"><b>${esc(c.role)}</b><span>${esc(c.company)}${c.location ? ` · ${esc(c.location)}` : ""}</span></span></button>`).join("")}</div></div>`;
  else if (e.none) html = `<div class="strip warn" id="applied"><span class="strip-ico">${ICON.copy}</span><div><b>Application sent</b><span>This job isn't in Jobcraft yet. Save it from its listing to track it.</span></div></div>`;
  if (!html) return;
  app.insertAdjacentHTML("afterbegin", html);
  for (const b of document.querySelectorAll("#applied .pick")) {
    b.onclick = async () => {
      const res = await fetch(`${BASE}/api/jobs/applied`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: b.dataset.id }) }).then((r) => r.json()).catch(() => ({}));
      await chrome.storage.session.set({ lastApplied: { ...e, ...res, choices: undefined } });
      showApplied();
    };
  }
}
chrome.storage.onChanged.addListener((c, area) => { if (area === "session" && c.lastApplied) showApplied(); });

/* ---------- Autofill the application form on this page ---------- */
function autofillCard() {
  return `<div class="card" id="autofill">
    <div class="desc-head"><b>Application form</b><span class="pill info">Autofill</span></div>
    <p class="muted" style="margin:0 0 10px">Fill this form from your Jobcraft profile and saved answers. Nothing is submitted - you check and send it.</p>
    <button class="btn btn-clay" id="fill">Autofill this form</button>
    <div class="af-out"></div>
  </div>`;
}

function wireAutofill() {
  const b = document.getElementById("fill");
  if (b) b.onclick = autofill;
}

async function autofill() {
  const btn = document.getElementById("fill");
  const out = document.querySelector("#autofill .af-out");
  btn.disabled = true;
  btn.textContent = "Filling...";
  let data = null;
  try {
    const r = await fetch(`${BASE}/api/profile/apply`, { credentials: "include" });
    if (r.ok) data = await r.json();
  } catch {}
  if (!data) {
    btn.disabled = false;
    btn.textContent = "Autofill this form";
    out.innerHTML = `<div class="note warn" style="margin-top:10px">Log in to <a class="inline-link" href="${BASE}" target="_blank">Jobcraft</a> first, then press Autofill again.</div>`;
    return;
  }
  const res = await chrome.scripting.executeScript({ target: { tabId: current.tabId, allFrames: true }, func: jobcraftAutofill, args: [data] }).catch(() => []);
  const sum = res.reduce((t, r) => ({ filled: t.filled + (r.result?.filled || 0), open: [...t.open, ...(r.result?.open || [])], files: t.files + (r.result?.files || 0) }), { filled: 0, open: [], files: 0 });
  const missing = ["notice_period", "expected_ctc", "phone"].filter((k) => !data.fields[k]);
  btn.disabled = false;
  btn.textContent = "Autofill again";
  out.innerHTML = `
    <div class="note ${sum.filled ? "good" : "warn"}" style="margin-top:10px">${sum.filled ? `Filled <b>&nbsp;${sum.filled} field${sum.filled > 1 ? "s" : ""}&nbsp;</b> (outlined in orange). Check them, then submit yourself.` : "Nothing to fill - the fields are filled already, or this form isn't readable."}</div>
    ${sum.files ? `<div class="note" style="margin-top:8px">Attach your resume to the form yourself (Jobcraft never uploads files for you).</div>` : ""}
    ${missing.length ? `<div class="note" style="margin-top:8px">Add your ${missing.map((k) => ({ notice_period: "notice period", expected_ctc: "expected CTC", phone: "phone" })[k]).join(", ")} in your <a class="inline-link" target="_blank" href="${BASE}/profile">Jobcraft profile</a> to fill more next time.</div>` : ""}
    ${sum.open.length ? `<div style="margin-top:12px"><b style="font-size:13px">Questions to answer yourself</b><ul class="af-list">${[...new Set(sum.open)].slice(0, 6).map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
      <button class="btn btn-soft" id="keep" style="margin-top:8px">Save my answers to Jobcraft</button><div class="muted" style="margin-top:6px;font-size:12px">Type them on the form first. Saved answers fill in automatically next time.</div></div>` : ""}`;
  const keep = document.getElementById("keep");
  if (keep) keep.onclick = saveAnswers;
}

async function saveAnswers() {
  const keep = document.getElementById("keep");
  keep.disabled = true;
  keep.textContent = "Saving...";
  const res = await chrome.scripting.executeScript({ target: { tabId: current.tabId, allFrames: true }, func: jobcraftReadAnswers }).catch(() => []);
  const answers = res.flatMap((r) => r.result || []);
  let saved = 0;
  if (answers.length) {
    const r = await fetch(`${BASE}/api/profile/apply`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }) }).then((x) => x.json()).catch(() => ({}));
    saved = r.saved || 0;
  }
  keep.textContent = saved ? `Saved ${saved} answer${saved > 1 ? "s" : ""}` : "No typed answers found";
  setTimeout(() => { keep.disabled = false; keep.textContent = "Save my answers to Jobcraft"; }, 3000);
}
