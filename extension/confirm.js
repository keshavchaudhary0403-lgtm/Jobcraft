/*
 * Runs on application pages (company job boards, LinkedIn, Indeed, Naukri). It only watches for the
 * "application submitted" confirmation; when it appears it tells the extension, which marks the matching
 * saved job in Jobcraft as Applied today. It reads nothing else and never touches the form.
 */
(() => {
  if (window.__jobcraftConfirm) return;
  window.__jobcraftConfirm = true;

  const SAID = /thank(s| you) for (applying|your application|submitting)|application (has been |was )?(successfully )?(submitted|received|sent)|we('ve| have) received your application|successfully (applied|submitted)|your application was sent|you have (successfully )?applied|application complete/i;
  const host = location.hostname;
  const linkedin = /(^|\.)linkedin\.com$/.test(host);
  let reported = "";

  function guess(hit) {
    const parts = location.pathname.split("/").filter(Boolean);
    let company = "";
    if (/greenhouse\.io$/.test(host)) company = new URLSearchParams(location.search).get("for") || (parts[0] === "embed" ? "" : parts[0] || "");
    else if (/lever\.co$|ashbyhq\.com$/.test(host)) company = parts[0] || "";
    else if (/myworkdayjobs\.com$/.test(host)) company = host.split(".")[0];
    if (hit) {
      const m = (hit.innerText || "").match(/sent to ([^\n!.]+)/i);
      if (m) company = m[1].trim();
    }
    // the role: a heading or title part that isn't the thank-you message or a generic word
    const generic = /^(apply|application|careers?|jobs?|thank|confirmation|submitted|home)\b/i;
    const t = document.title.split(/\s[|–—-]\s/).map((x) => x.trim()).filter((x) => x && !SAID.test(x) && !generic.test(x));
    const h = [...document.querySelectorAll("h1, h2")].map((e) => (e.innerText || "").trim().split("\n")[0]).find((x) => x && x.length < 120 && !SAID.test(x) && !generic.test(x));
    if (!company && t.length > 1) company = t[1];
    const role = (h || t[0] || "").slice(0, 120);
    return { company: company.replace(/[-_]+/g, " ").trim().slice(0, 80), role };
  }

  function check() {
    const scope = linkedin
      ? document.querySelectorAll("[role='dialog'], .artdeco-modal")
      : document.querySelectorAll("h1, h2, h3, [role='alert'], [role='status'], [role='dialog'], [class*='confirm' i], [class*='success' i], [class*='thank' i], [data-automation-id*='onfirm' i]");
    const hit = [...scope].find((el) => SAID.test((el.innerText || "").slice(0, 600)));
    const byUrl = !linkedin && /\/(thanks|thank-you|thankyou|confirmation|application-submitted|submitted)(\/|$)/i.test(location.pathname);
    if (!hit && !byUrl) return;
    const key = location.href.split("?")[0] + "|" + (hit ? (hit.innerText || "").slice(0, 60) : "");
    if (key === reported) return;
    reported = key;
    try { chrome.runtime.sendMessage({ type: "jobcraft-applied", url: location.href, ...guess(hit) }); } catch {}
  }

  let timer = null;
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(check, 800); }).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(check, 800);
})();
