/**
 * Autofill for application forms. Both functions run inside the job's page (and its frames - Greenhouse is
 * often an iframe on the company's site), only when the user presses "Autofill" / "Save answers" in the panel.
 * They fill empty fields only, outline what they filled in orange, and never press Submit.
 * Must be self-contained (injected with chrome.scripting.executeScript).
 */

function jobcraftAutofill(data) {
  const f = (data && data.fields) || {};
  const answers = (data && data.answers) || [];
  const NEVER = /gender|\bsex\b|pronoun|\brace\b|ethnic|caste|religio|veteran|disabilit|date of birth|\bdob\b|\bage\b|marital|password|captcha|social security|aadhaa?r|\bpan\b|passport|signature/i;
  const RULES = [
    [/first\s*name|given\s*name|fore\s*name/i, "first_name"],
    [/last\s*name|surname|family\s*name/i, "last_name"],
    [/full\s*name|^name$|your name|candidate name|legal name/i, "full_name"],
    [/e-?mail/i, "email"],
    [/phone|mobile|contact number|whatsapp/i, "phone"],
    [/linked\s*in/i, "linkedin"],
    [/github/i, "github"],
    [/portfolio|personal (web)?site|^website|blog/i, "portfolio"],
    [/notice/i, "notice_period"],
    [/expect.*(ctc|salary|compensation|pay|package)|(ctc|salary|compensation|package).*expect/i, "expected_ctc"],
    [/(current|present).*(ctc|salary|compensation|package)|(ctc|salary|package).*(current|present)|^ctc$/i, "current_ctc"],
    [/experience.*years|years.*experience|^(total |relevant )?experience$/i, "experience_years"],
    [/current (job )?title|current (role|designation|position)|^designation$/i, "current_title"],
    [/relocat/i, "relocate"],
    [/authori[sz](ed|ation)|work permit|sponsor|visa/i, "work_authorization"],
    [/^(current )?(city|location)$|where are you (based|located)|current location|city of residence/i, "city"],
  ];
  const STOP = new Set(["the", "you", "your", "and", "for", "are", "with", "this", "that", "our", "what", "why", "how", "have", "about", "please", "describe", "tell", "want", "would", "like", "briefly", "share"]);
  // Same intent, different words: "join us" = "work at Acme"; the company's own name and "company" carry no meaning here.
  const SAME = { work: "join", working: "join", joining: "join", apply: "join", applying: "join", company: "", organisation: "", organization: "", firm: "", team: "", job: "role", position: "role", opportunity: "role" };
  const own = new Set(String(document.title + " " + location.hostname).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !["careers", "apply", "jobs", "application", "www"].includes(w)));
  const toks = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).map((w) => (Object.hasOwn(SAME, w) ? SAME[w] : w)).filter((w) => w.length > 2 && !STOP.has(w) && !own.has(w)));
  const sim = (a, b) => {
    const A = toks(a), B = toks(b);
    if (!A.size || !B.size) return 0;
    let n = 0;
    A.forEach((w) => { if (B.has(w)) n++; });
    return n / Math.min(A.size, B.size);
  };
  const clean = (t) => String(t || "").replace(/\s+/g, " ").replace(/[*✱]/g, "").trim();
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const labelOf = (el) => {
    let t = "";
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) t = l.innerText; }
    if (!t) { const l = el.closest("label"); if (l) t = l.innerText; }
    if (!t && el.getAttribute("aria-labelledby")) t = el.getAttribute("aria-labelledby").split(/\s+/).map((id) => document.getElementById(id)?.innerText || "").join(" ");
    if (!t) t = el.getAttribute("aria-label") || "";
    if (!t) {
      let p = el.parentElement;
      for (let i = 0; i < 4 && p && !t; i++, p = p.parentElement) {
        const lab = p.querySelector("label, legend, [class*='label' i], [data-automation-id*='label' i]");
        if (lab && !lab.contains(el)) t = lab.innerText;
      }
    }
    if (!t) t = el.getAttribute("placeholder") || el.name || "";
    return clean(t).slice(0, 300);
  };
  const setVal = (el, v) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    el.focus();
    if (setter) setter.call(el, v); else el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.blur();
    el.style.outline = "2px solid #ff6700";
    el.style.outlineOffset = "1px";
    el.dataset.jobcraft = "filled";
  };
  const pickOption = (sel, v) => {
    const want = String(v).toLowerCase().trim();
    if (!want) return null;
    const opts = [...sel.options].filter((o) => o.value !== "" && !/^select|^choose|^--/i.test(o.text.trim()));
    const yes = /^(yes|y\b|open|willing|sure)/.test(want), no = /^(no|n\b|not)/.test(want);
    return (
      opts.find((o) => o.text.toLowerCase().trim() === want) ||
      (yes && opts.find((o) => /^yes/i.test(o.text.trim()))) ||
      (no && opts.find((o) => /^no/i.test(o.text.trim()))) ||
      opts.find((o) => want.length > 2 && o.text.toLowerCase().includes(want)) ||
      null
    );
  };

  let filled = 0;
  const open = [];
  let files = 0;
  const els = [...document.querySelectorAll("input, textarea, select")].filter((el) => visible(el) && !el.disabled && !el.readOnly);
  for (const el of els) {
    const type = (el.type || "").toLowerCase();
    if (type === "file") { files++; continue; }
    if (/hidden|submit|button|reset|image|checkbox|radio|password|search|date|range|color/.test(type)) continue;
    if (el.closest("[role='search'], header, nav")) continue;
    const label = labelOf(el);
    if (!label || NEVER.test(label)) continue;
    const empty = el instanceof HTMLSelectElement ? !el.value || /^select|^choose|^--/i.test(el.options[el.selectedIndex]?.text || "") : !String(el.value || "").trim();
    if (!empty) continue;

    const rule = RULES.find(([re]) => re.test(label));
    let value = rule ? f[rule[1]] : "";
    if (rule && rule[1] === "phone" && type !== "tel" && /country|code/i.test(label)) value = "";
    if (!value && (el instanceof HTMLTextAreaElement || label.length > 25)) {
      const best = answers.map((a) => ({ a, s: sim(a.q, label) })).sort((x, y) => y.s - x.s)[0];
      if (best && best.s >= 0.6) value = best.a.a;
    }
    if (value) {
      if (el instanceof HTMLSelectElement) {
        const o = pickOption(el, value);
        if (o) { setVal(el, o.value); filled++; }
      } else {
        setVal(el, String(value));
        filled++;
      }
    } else if (el instanceof HTMLTextAreaElement || label.length > 25) {
      open.push(label);
    }
  }
  return { filled, open, files };
}

/** The answers the user typed into long questions on this form - to keep them as saved answers. */
function jobcraftReadAnswers() {
  const NEVER = /gender|\bsex\b|pronoun|\brace\b|ethnic|caste|religio|veteran|disabilit|date of birth|\bage\b|marital|password|salary|ctc|compensation|phone|e-?mail|address/i;
  const clean = (t) => String(t || "").replace(/\s+/g, " ").replace(/[*✱]/g, "").trim();
  const out = [];
  for (const el of document.querySelectorAll("textarea, input[type='text'], input:not([type])")) {
    const v = String(el.value || "").trim();
    if (!v || v.length < 3) continue;
    let label = "";
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) label = l.innerText; }
    if (!label) { const l = el.closest("label"); if (l) label = l.innerText; }
    if (!label) label = el.getAttribute("aria-label") || "";
    label = clean(label);
    // long questions only (not name / email boxes), and nothing sensitive
    if (label.length < 15 || NEVER.test(label)) continue;
    if (!(el instanceof HTMLTextAreaElement) && label.length < 25) continue;
    out.push({ q: label.slice(0, 300), a: v.slice(0, 4000) });
  }
  return out;
}
