/*
 * The panel belongs to the tab you open it on (not the whole window):
 * click the Jobcraft icon on a job tab -> the panel opens for that tab and follows the jobs you open in it.
 * Other tabs - including the Jobcraft tab that "Send" opens - have no panel, so they keep their full width.
 */
const JOBCRAFT = ["https://jobcraft-sooty.vercel.app", "http://localhost:3000"];
const isJobcraft = (url = "") => JOBCRAFT.some((j) => url.startsWith(j));

async function setup() {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  await chrome.sidePanel.setOptions({ enabled: false }).catch(() => {}); // no window-wide panel
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

chrome.action.onClicked.addListener((tab) => {
  if (!tab.id || isJobcraft(tab.url)) return;
  // must stay synchronous with the click so Chrome allows opening the panel
  chrome.sidePanel.setOptions({ tabId: tab.id, path: "sidepanel.html", enabled: true });
  chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
});

// If a tab with the panel is navigated to Jobcraft, the panel steps aside there.
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.url && isJobcraft(info.url)) chrome.sidePanel.setOptions({ tabId, enabled: false }).catch(() => {});
});

/* ---------- Applied automatically ----------
 * confirm.js saw an application's "submitted" message: mark the matching saved job as Applied in Jobcraft.
 * The panel shows what happened (or asks which job it was, when several match).
 */
const API = "https://jobcraft-sooty.vercel.app";

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "jobcraft-applied") markApplied(msg);
});

async function markApplied(msg) {
  let data = {};
  try {
    const res = await fetch(`${API}/api/jobs/applied`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: msg.url, company: msg.company, role: msg.role }) });
    data = res.ok ? await res.json() : { error: res.status === 401 ? "login" : "failed" };
  } catch {
    data = { error: "failed" };
  }
  await chrome.storage.session.set({ lastApplied: { at: Date.now(), url: msg.url, company: msg.company, role: msg.role, ...data } }).catch(() => {});
  if (data.marked) {
    chrome.action.setBadgeBackgroundColor({ color: "#1f9d61" });
    chrome.action.setBadgeText({ text: "✓" });
    setTimeout(refreshBadge, 8000);
  }
}

/* ---------- Follow-ups due: a count on the Jobcraft icon ---------- */
async function refreshBadge() {
  let n = 0;
  try {
    const res = await fetch(`${API}/api/jobs/followups`, { credentials: "include" });
    if (res.ok) n = (await res.json()).count || 0;
  } catch {}
  chrome.action.setBadgeBackgroundColor({ color: "#ff6700" });
  chrome.action.setBadgeText({ text: n ? String(n) : "" });
  chrome.action.setTitle({ title: n ? `Jobcraft - ${n} follow-up${n > 1 ? "s" : ""} due` : "Open Jobcraft" });
}
chrome.alarms.create("jobcraft-followups", { periodInMinutes: 180 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "jobcraft-followups") refreshBadge(); });
chrome.runtime.onStartup.addListener(refreshBadge);
chrome.runtime.onInstalled.addListener(refreshBadge);
