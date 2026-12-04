/**
 * Runs inside the job page the user is looking at, only when they click the extension.
 * Reads that one page: company, role, location, link, the job description and (LinkedIn) the hiring team it names. Nothing else.
 * Must be self-contained (it is injected with chrome.scripting.executeScript).
 */
async function jobcraftExtract() {
  const clean = (t) => (t || "").replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  const text = (el) => (el ? clean(el.innerText || el.textContent || "") : "");
  // Job description text that keeps the page's bold as **marks** and list items as "• " lines (Jobcraft shows them
  // as headings, bold and bullets again). Briefly adds the marks to the page, reads the text, then removes them.
  const rich = (el) => {
    if (!el) return "";
    const added = [];
    const put = (node, where, str) => { const t = document.createTextNode(str); node[where](t); added.push(t); };
    for (const b of el.querySelectorAll("strong, b, h1, h2, h3, h4")) {
      if (b.closest("button") || b.parentElement?.closest("strong, b, h1, h2, h3, h4")) continue;
      // wrap the visible words only, not a line break inside the bold tag
      const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() ? 1 : 3) });
      const firstT = w.nextNode();
      if (!firstT) continue;
      let lastT = firstT;
      for (let n = w.nextNode(); n; n = w.nextNode()) lastT = n;
      put(firstT, "before", "**"); put(lastT, "after", "**");
    }
    for (const li of el.querySelectorAll("li")) {
      if (/^\s*[•●▪◦‣∙·*\-–—]\s/.test(li.innerText || "")) continue;
      const ol = li.parentElement?.tagName === "OL";
      put(li, "prepend", ol ? `${[...li.parentElement.children].indexOf(li) + 1}. ` : "• ");
    }
    try { return clean((el.innerText || el.textContent || "").replace(/\*\*[ \t]*\*\*/g, " ")); }
    finally { added.forEach((n) => n.remove()); }
  };
  // Job boards (not a company's own site) - their links are never the company's website.
  const boards = /(linkedin|licdn|naukri|naukimg|infoedge|ambitionbox|indeed|glassdoor|foundit|monster|instahyre|iimjobs|hirist|wellfound|cutshort|shine\.com|timesjobs|apna\.co|internshala|ziprecruiter|google|facebook|twitter|x\.com|instagram|youtube|apple|play\.)/i;

  // A description written as HTML (from the page's job data) -> text with **bold** and "• " bullets, like rich().
  const fromHtml = (html) => {
    if (!html) return "";
    if (!/<[a-z]/i.test(html) && /&lt;/.test(html)) html = new DOMParser().parseFromString(html, "text/html").body.textContent || "";
    const doc = new DOMParser().parseFromString(html, "text/html"); // parsed only, never run
    const BLOCK = /^(P|DIV|SECTION|ARTICLE|UL|OL|H[1-6]|TABLE|TR|BLOCKQUOTE|HEADER|FOOTER)$/;
    let out = "";
    const mark = () => { const m = out.match(/\s*$/)[0]; out = out.slice(0, out.length - m.length) + "**" + m; }; // ** before trailing space/line break
    const walk = (n, inBold) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { out += c.nodeValue.replace(/\s+/g, " "); continue; }
        if (c.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(c.tagName)) continue;
        const t = c.tagName;
        if (t === "BR") { out += "\n"; continue; }
        if (t === "LI") { out += "\n• "; walk(c, inBold); out += "\n"; continue; }
        const bold = !inBold && /^(STRONG|B|H[1-6])$/.test(t) && !!c.textContent.trim();
        const block = BLOCK.test(t);
        if (block) out += "\n";
        if (bold) out += "**";
        walk(c, inBold || bold);
        if (bold) mark();
        if (block) out += "\n";
      }
    };
    walk(doc.body, false);
    return clean(out.replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\*\*(\s*)\*\*/g, "$1").replace(/^\*\*\s+/gm, "**").replace(/•\s*\n/g, "• "));
  };

  // The job data most job sites and careers pages embed for search engines (schema.org JobPosting).
  const ldJob = () => {
    const found = [];
    const visit = (x) => {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) return x.forEach(visit);
      const type = [].concat(x["@type"] || []);
      if (type.includes("JobPosting")) found.push(x);
      if (x["@graph"]) visit(x["@graph"]);
    };
    for (const sc of document.querySelectorAll('script[type="application/ld+json"]')) {
      try { visit(JSON.parse(sc.textContent || "")); } catch {}
    }
    const j = found[0];
    if (!j) return null;
    const str = (v) => (typeof v === "string" ? v : v?.name || "").trim();
    const org = typeof j.hiringOrganization === "string" ? { name: j.hiringOrganization } : j.hiringOrganization || {};
    const places = [].concat(j.jobLocation || []).map((l) => {
      const a = l?.address || {};
      if (typeof a === "string") return a;
      const city = str(a.addressLocality), region = str(a.addressRegion), country = str(a.addressCountry);
      return [city, region !== city ? region : ""].filter(Boolean).join(", ") || country;
    }).filter(Boolean);
    const remote = /TELECOMMUTE/i.test(String(j.jobLocationType || ""));
    const site = [org.sameAs, org.url].flat().find((u) => typeof u === "string" && /^https?:/.test(u) && !boards.test(u));
    return {
      title: str(j.title),
      company: str(org.name),
      logo: typeof org.logo === "string" ? org.logo : org.logo?.url || "",
      website: site || "",
      location: places[0] || (remote ? "Remote" : ""),
      jd: fromHtml(String(j.description || "")),
    };
  };

  // Friendly names for job sites (anything else shows its own address).
  const SITES = [[/indeed\./, "Indeed"], [/glassdoor\./, "Glassdoor"], [/foundit\.|monsterindia\./, "Foundit"], [/monster\./, "Monster"], [/instahyre\./, "Instahyre"],
    [/iimjobs\./, "iimjobs"], [/hirist\./, "Hirist"], [/wellfound\.|angel\.co$/, "Wellfound"], [/cutshort\./, "Cutshort"], [/shine\.com$/, "Shine"],
    [/timesjobs\./, "TimesJobs"], [/apna\.co$/, "Apna"], [/internshala\./, "Internshala"], [/ziprecruiter\./, "ZipRecruiter"], [/greenhouse\.io$/, "Greenhouse"],
    [/lever\.co$/, "Lever"], [/myworkdayjobs\.com$|workday\.com$/, "Workday"], [/ashbyhq\.com$/, "Ashby"], [/smartrecruiters\.com$/, "SmartRecruiters"], [/workable\.com$/, "Workable"]];
  const first = (...sels) => {
    for (const s of sels) {
      for (const el of document.querySelectorAll(s)) {
        const t = text(el);
        if (t) return t;
      }
    }
    return "";
  };
  const firstEl = (...sels) => {
    for (const s of sels) {
      const el = document.querySelector(s);
      if (el && text(el).length > 150) return el;
    }
    return null;
  };
  const selection = clean(String(window.getSelection ? window.getSelection() : ""));
  const host = location.hostname.replace(/^www\./, "");
  const out = { site: (SITES.find(([re]) => re.test(host)) || [, host])[1], url: location.href, company: "", role: "", location: "", jd: "", how: "" };

  // ---------- LinkedIn ----------
  if (/(^|\.)linkedin\.com$/.test(host)) {
    out.site = "LinkedIn";
    // LinkedIn swaps jobs without reloading: the address changes first, the tab title and the job panel follow.
    // So read only once the panel for the job in the address is in (and the tab title, "Role | Company | LinkedIn", matches it).
    const titleParts = () => document.title.replace(/^\(\d+\)\s*/, "").replace(/\s*\|\s*LinkedIn\s*$/i, "").split(/\s*\|\s*/);
    const aboutHead = () => [...document.querySelectorAll("h2, h3, h4, p, span, div")].filter((e) => /^about the job$/i.test((e.innerText || "").trim())).pop();
    const jobId = () => new URLSearchParams(location.search).get("currentJobId") || (location.pathname.match(/\/jobs\/view\/(\d+)/) || [])[1] || "";
    // The open job's panel: climb from "About the job" to the block that also holds the job's title link -
    // a link to this job's id (/jobs/view/<id>) whose text is the role. A panel still showing the previous job
    // has no such link. Stay in the job's column so it never reaches the job list on the left.
    // In search results (jobs swap in place) the title is a link to the job's id; on a job's own page it is plain text.
    const inSearch = () => new URLSearchParams(location.search).has("currentJobId");
    const titleLink = (p, id, role) =>
      inSearch()
        ? [...p.querySelectorAll(`a[href*="${id}"]`)].some((a) => (a.innerText || "").trim().split("\n")[0].trim() === role)
        : [...p.querySelectorAll("h1, h2, a, p, span, div")].some((e) => e.children.length <= 3 && (e.innerText || "").trim() === role);
    const paneFor = (id, role) => {
      const head = aboutHead();
      if (!head || !id || !role) return null;
      const left = head.getBoundingClientRect().left;
      let p = head;
      while (p && !titleLink(p, id, role)) {
        p = p.parentElement;
        if (!p || p === document.body) return null;
        const r = p.getBoundingClientRect();
        if (r.width > 0 && r.left < left - 80) return null; // (zero-size wrappers don't count)
      }
      return p;
    };
    const words = (el) => (el?.innerText || "").split(/\s+/).filter(Boolean).length;
    const oldLayout = () => document.querySelector(".job-details-jobs-unified-top-card__job-title, .top-card-layout__title") && document.querySelector("#job-details, .jobs-description__content, .show-more-less-html__markup");
    let ready = false;
    for (let i = 0; i < 24 && !ready; i++) {
      const parts = titleParts();
      // ready = this job's panel is in (its title link matches the tab title) and has its description
      const pane = parts.length >= 2 ? paneFor(jobId(), parts[0]) : null;
      ready = !!oldLayout() || (!!pane && words(pane) > 120);
      if (!ready) await new Promise((r) => setTimeout(r, 250));
    }
    if (!ready) out.waiting = true; // still loading - the panel asks to press Recheck
    const id = jobId();
    if (id) out.url = `https://www.linkedin.com/jobs/view/${id}/`;
    out.role = first(
      ".job-details-jobs-unified-top-card__job-title h1",
      ".job-details-jobs-unified-top-card__job-title",
      ".jobs-unified-top-card__job-title",
      ".top-card-layout__title",
      "h1"
    );
    out.company = first(
      ".job-details-jobs-unified-top-card__company-name a",
      ".job-details-jobs-unified-top-card__company-name",
      ".jobs-unified-top-card__company-name a",
      ".topcard__org-name-link",
      ".top-card-layout__second-subline a"
    );
    out.location = first(
      ".job-details-jobs-unified-top-card__primary-description-container .tvm__text",
      ".job-details-jobs-unified-top-card__bullet",
      ".jobs-unified-top-card__bullet",
      ".topcard__flavor--bullet"
    ).split(/[·\n]/)[0].trim();
    const jd = firstEl("#job-details", ".jobs-description__content", ".jobs-box__html-content", ".jobs-description", ".show-more-less-html__markup", ".description__text");
    if (jd) { out.jd = rich(jd); out.how = "page"; }

    // LinkedIn's newer layout has no stable class names: use the "About the job" heading,
    // and the tab title, which reads "Role | Company | LinkedIn".
    const parts = titleParts();
    if (!out.role && parts.length >= 2) out.role = parts[0];
    if (!out.company && parts.length >= 2) out.company = parts[1];
    // The open job's panel (not the job list on the left, not the rest of the page)
    const pane = paneFor(id, out.role);
    // LinkedIn says so on the job itself when the employer stopped taking applications
    out.closed = /no longer accepting applications/i.test((pane || document.querySelector("main"))?.innerText || "");
    if (!out.jd && pane) {
      const head = [...pane.querySelectorAll("h2, h3, h4, p, span, div")].filter((e) => /^about the job$/i.test((e.innerText || "").trim())).pop();
      if (head) {
        let box = head;
        while (box && box !== pane && words(box) < 80) box = box.parentElement;
        if (box) {
          // open the full description, as the user would by clicking "more"
          const more = [...box.querySelectorAll("button, a, span[role=button]")].find((b) => /^(…\s*)?(see |show )?more$/i.test((b.innerText || b.getAttribute("aria-label") || "").trim()));
          if (more) { more.click(); await new Promise((r) => setTimeout(r, 600)); }
          out.jd = rich(box)
            .replace(/^(\*\*)?about the job(\*\*)?\s*/i, "")
            .split("\n")
            .filter((l) => !/^(null|…\s*more|show less|see less)$/i.test(l.trim()))
            .join("\n");
          out.how = "page";
        }
      }
    }
    const scope = pane;
    // Location sits right after the company in the job's header: "Curefit • Delhi, India (On-site) · 3 days ago"
    if (!out.location && out.company && scope) {
      const esc = out.company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp("^" + esc + "\\s*[•·]\\s*([^•·\\n]+)");
      const hit = [...scope.querySelectorAll("p, span, div")]
        .filter((e) => (e.innerText || "").length < 200)
        .map((e) => (e.innerText || "").trim().replace(/\s+/g, " "))
        .map((t) => re.exec(t))
        .find(Boolean);
      if (hit) out.location = hit[1].replace(/\s*\((on-site|remote|hybrid)\)\s*$/i, "").trim();
    }
    // "Meet the hiring team": the people LinkedIn names on this job (only when the post shows them).
    out.contacts = [];
    // the heading is an h2 in the older layout and a plain <p> in the newer one: take the innermost element with that text
    const team = [...document.querySelectorAll("h2, h3, h4, p, span, div")].filter((e) => /^meet the hiring team$/i.test((e.innerText || "").trim())).pop();
    if (team) {
      let box = team.parentElement;
      while (box && !box.querySelector('a[href*="/in/"]') && box !== document.body) box = box.parentElement;
      const seen = new Set();
      const noise = /^(message|follow|connect|job poster|verified|premium|·|•|\d+(st|nd|rd|th)\+?( degree connection)?|view .*profile|mutual connection.*)$/i;
      for (const a of box && box !== document.body ? box.querySelectorAll('a[href*="/in/"]') : []) {
        const slug = (a.getAttribute("href").match(/\/in\/([^/?#]+)/) || [])[1];
        if (!slug || seen.has(slug)) continue;
        // the person's card: the largest block around this link that holds no other profile
        let card = a;
        while (card.parentElement && card.parentElement !== box && new Set([...card.parentElement.querySelectorAll('a[href*="/in/"]')].map((l) => (l.getAttribute("href").match(/\/in\/([^/?#]+)/) || [])[1])).size === 1) card = card.parentElement;
        const lines = text(card).split("\n")
          .map((l) => l.replace(/\s*[•·]\s*(1st|2nd|3rd\+?)\b.*$/i, "").replace(/\s*\((he|she|they)\/\w+\)\s*$/i, "").trim())
          .filter((l) => l && !noise.test(l));
        const name = (text(a).split("\n")[0] || lines[0] || "").replace(/\s*[•·]\s*(1st|2nd|3rd\+?)\b.*$/i, "").trim();
        if (!name || name.length > 60 || /linkedin/i.test(name)) continue;
        seen.add(slug);
        const title = lines.find((l) => l !== name && l.length > 3 && l.length < 160) || "";
        out.contacts.push({ name, title, url: `https://www.linkedin.com/in/${slug}/` });
        if (out.contacts.length >= 3) break;
      }
    }

    // fallback: a short "City, Country · 2 days ago" line that isn't the title block
    if (!out.location && scope) {
      const line = [...scope.querySelectorAll("p, span")].find((e) => {
        const t = (e.innerText || "").trim();
        return t.length < 160 && !t.includes("\n") && /·/.test(t) && /(ago|applicant|clicked apply|reposted|people)/i.test(t) && !(out.role && t.includes(out.role));
      });
      if (line) out.location = line.innerText.split("·")[0].trim();
    }
    out.location = out.location.replace(/\s*\((on-site|remote|hybrid)\)\s*$/i, "").trim();
    // never guess from the whole LinkedIn page (it reads the menus and the job list)
    out.noGuess = true;
  }

  // ---------- Naukri ----------
  else if (/(^|\.)naukri\.com$/.test(host)) {
    out.site = "Naukri";
    out.url = location.href.split("?")[0];
    out.role = first('h1[class*="jd-header-title"]', 'header h1', "h1");
    out.company = first('[class*="jd-header-comp-name"] a', '[class*="jd-header-comp-name"]', '[class*="comp-name"] a').replace(/\s*\d(\.\d)?\s*(\d+\s*)?Reviews?.*$/i, "").trim();
    out.location = first('[class*="jhc__location"] a', '[class*="location"] a', '[class*="jhc__location"]').split(/\n/)[0].trim();
    const jd = firstEl('[class*="dang-inner-html"]', 'section[class*="job-desc"]', '[class*="JDC__job-desc"]', '.job-desc', '[class*="job-desc"]');
    if (jd) {
      // keep "Role / Industry / Key skills" details that Naukri lists under the description
      const details = text(document.querySelector('[class*="other-details"]'));
      // key-skill tags sit side by side with no separator - read each tag on its own
      const skills = [...new Set([...document.querySelectorAll('[class*="key-skill"] a, [class*="key-skill"] span[class*="chip"], [class*="key-skill"] [class*="chip"]')].map(text).filter((t) => t && t.length < 60))];
      out.jd = clean(rich(jd) + (details ? "\n\n" + details : "") + (skills.length ? "\n\nKey skills: " + skills.join(", ") : ""));
      out.how = "page";
    }
  }

  // ---------- Indeed (a job page, or the job open beside the search results) ----------
  else if (/(^|\.)indeed\./.test(host)) {
    const q = new URL(location.href).searchParams;
    const jk = q.get("jk") || q.get("vjk");
    if (jk) out.url = `${location.origin}/viewjob?jk=${jk}`;
    // Newer layout: data-testid markers (vj-...). Older layout: jobsearch-* ids and classes.
    const pane = document.querySelector('[data-testid="viewjob-main-content"], #jobsearch-ViewjobPaneWrapper, .jobsearch-RightPane, .jobsearch-ViewJobLayout') || document;
    const inPane = (...sels) => { for (const sel of sels) { const t = text(pane.querySelector(sel)); if (t) return t; } return ""; };
    out.role = inPane('[data-testid="vj-job-title"]', '[data-testid="jobsearch-JobInfoHeader-title"]', "h1.jobsearch-JobInfoHeader-title", ".jobsearch-JobInfoHeader-title")
      .split("\n")[0].replace(/\s*-\s*job post$/i, "").trim();
    const meta = text(pane.querySelector('[data-testid="company-info-metadata"]')).split("\n").map((l) => l.trim()).filter(Boolean);
    out.company = (meta[0] || inPane('[data-testid="inlineHeader-companyName"]', '[data-company-name="true"]', ".jobsearch-CompanyInfoContainer a")).split("\n")[0].trim();
    out.location = (meta.find((l, k) => k > 0 && !/^\d(\.\d)?$|reviews?|out of 5/i.test(l)) ||
      inPane('[data-testid="inlineHeader-companyLocation"]', '[data-testid="job-location"]', '[data-testid="jobsearch-JobInfoHeader-companyLocation"]')).split("\n")[0].replace(/^•\s*/, "").trim();
    // the description: the biggest block next to the "Full job description" heading, or the older #jobDescriptionText
    const head = pane.querySelector('[data-testid="vj-job-description-heading"]');
    const jd = pane.querySelector("#jobDescriptionText, .jobsearch-jobDescriptionText") ||
      (head ? [...head.parentElement.children].filter((e) => e !== head).sort((a, b) => (b.innerText || "").length - (a.innerText || "").length)[0] : null);
    if (jd && text(jd).length > 100) { out.jd = rich(jd); out.how = "page"; }
    // Indeed shows some employers' logos (no alt text): in the job's own header, or on its card in the results
    const logoImg = [...document.querySelectorAll('[data-testid="brandingLogo"] img, [data-testid="jobsearch-CompanyAvatar-image"], [data-testid="viewjob-main-content"] img[src*="logo"]')]
      .find((img) => { const card = img.closest("td, li, [data-testid='viewjob-main-content']"); const t = card?.innerText || ""; return t.includes(out.company) && t.includes(out.role); });
    if (logoImg && (logoImg.currentSrc || logoImg.src).startsWith("https://")) out.logoUrl = logoImg.currentSrc || logoImg.src;
    out.closed = /this job has expired|no longer (available|accepting)/i.test(pane === document ? "" : pane.innerText || "");
    out.noGuess = true; // the rest of the page is the search results
  }

  // ---------- Glassdoor ----------
  else if (/(^|\.)glassdoor\./.test(host)) {
    // the open job's id: in the address on a job page; beside search results, in the job title's link
    const titleLink = document.querySelector('[data-test="job-title"]')?.closest("a");
    const jl = new URL(location.href).searchParams.get("jl") || (titleLink ? new URL(titleLink.href, location.href).searchParams.get("jl") : null);
    if (jl) out.url = `${location.origin}${titleLink ? new URL(titleLink.href, location.href).pathname : location.pathname}?jl=${jl}`;
    out.role = first('[data-test="job-title"]', 'h1[id^="jd-job-title"]', '[class*="JobDetails_jobTitle"]', "h1").split("\n")[0].trim();
    out.company = first('[data-test="employer-name"]', '[class*="EmployerProfile_employerName"]', '[class*="EmployerProfile_profileContainer"] h4')
      .split("\n")[0].replace(/\s*\d(\.\d)?\s*★?\s*$/, "").trim();
    out.location = first('[data-test="location"]', '[class*="JobDetails_location"]').split("\n")[0].trim();
    const jd = document.querySelector('[class*="JobDetails_jobDescription"], [data-test="jobDescriptionContent"], .jobDescriptionContent');
    if (jd) {
      const more = [...(jd.parentElement || jd).querySelectorAll("button")].find((b) => /^show more$/i.test((b.innerText || "").trim()));
      if (more) { more.click(); await new Promise((r) => setTimeout(r, 500)); }
      if (text(jd).length > 100) { out.jd = rich(jd); out.how = "page"; }
    }
    out.noGuess = true;
  }

  // ---------- Any site: the job data the page embeds (Foundit, Greenhouse, Lever, Workday, Indeed job pages...) ----------
  // Fills whatever the site-specific reading above left empty.
  if (!/(^|\.)linkedin\.com$/.test(host)) {
    const ld = ldJob();
    if (ld) {
      out.role = out.role || ld.title;
      out.company = out.company || ld.company;
      out.location = out.location || ld.location;
      out.website = out.website || ld.website;
      if (ld.logo && /^https:/.test(ld.logo)) out.ldLogo = ld.logo;
      if (!out.jd && ld.jd.split(/\s+/).length >= 30) { out.jd = ld.jd; out.how = "page"; }
    }
  }

  // ---------- Any other careers page: the biggest block of readable text ----------
  if (!out.jd && !out.noGuess) {
    let best = null, score = 0;
    for (const el of document.querySelectorAll("main, article, section, [role=main], div")) {
      if (el.closest("nav, header, footer, aside")) continue;
      const t = el.innerText || "";
      if (t.length < 400) continue;
      const blocks = el.querySelectorAll("p, li").length;
      const links = el.querySelectorAll("a").length;
      const s = Math.min(t.length, 12000) / 100 + blocks * 3 - links * 2;
      if (s > score) { score = s; best = el; }
    }
    if (best) { out.jd = rich(best); out.how = "guess"; }
    out.role = out.role || first("h1");
    out.company = out.company || (document.querySelector('meta[property="og:site_name"]')?.content || "").trim();
  }

  // ---------- Company logo and website (for Jobcraft's company identity) ----------
  const key = (t) => (t || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
  const ck = key(out.company);
  if (ck.length >= 2) {
    // the logo image the site shows for this company (alt text names the company)
    const logo = [...document.querySelectorAll("img")]
      .filter((i) => key(i.alt).includes(ck) && /logo|company/i.test(i.alt || "") && (i.currentSrc || i.src).startsWith("https://"))
      .sort((x, y) => (y.naturalWidth || y.width) - (x.naturalWidth || x.width))[0];
    if (logo && !out.logoUrl) out.logoUrl = logo.currentSrc || logo.src;
    // a link the page labels as the company's website (Naukri shows "<Company> website")
    const site = [...document.querySelectorAll('a[href^="http"]')].find((l) => /website/i.test(l.innerText || l.getAttribute("aria-label") || "") && !boards.test(l.href));
    if (site && !out.website) out.website = site.href;
  }

  if (!out.logoUrl && out.ldLogo) out.logoUrl = out.ldLogo;
  delete out.ldLogo;

  // A listing the site marks as closed (LinkedIn and Indeed are read above, from the job's own panel)
  if (out.closed === undefined) {
    const top = (document.querySelector("main") || document.body)?.innerText?.slice(0, 4000) || "";
    out.closed = /this job (has expired|is no longer (available|open|accepting))|job (posting )?(has )?(expired|been closed|been removed)|no longer accepting applications|position (has been )?filled|the job you('re| are) looking for (is no longer|has been)|this (position|posting|job) is (closed|no longer)/i.test(top);
  }

  // An application form on the page (or a job board's form embedded in it): the panel offers Autofill
  const fields = [...document.querySelectorAll("input, textarea, select")].filter((el) => !/hidden|submit|button|search|checkbox|radio|image|reset/i.test(el.type || "") && el.offsetParent !== null && !el.closest("header, nav, [role='search']"));
  const formy = (el) => /mail|name|phone|mobile|resume|cv|linkedin/i.test(`${el.name} ${el.id} ${el.type} ${el.autocomplete} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("placeholder") || ""}`);
  out.isForm = [...document.querySelectorAll("iframe")].some((fr) => /greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs|smartrecruiters|workable/i.test(fr.src || "")) ||
    (fields.length >= 3 && fields.filter(formy).length >= 2);

  // The user's highlighted text always wins - it's what they chose.
  if (selection.split(/\s+/).length >= 30) { out.jd = selection; out.how = "selection"; }

  out.jd = out.jd.slice(0, 30000);
  out.words = out.jd ? out.jd.split(/\s+/).filter(Boolean).length : 0;
  return out;
}
