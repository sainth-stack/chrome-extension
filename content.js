const FIELD_MAP = {
  name: ["name", "full name", "first name", "last name", "candidate name", "legal name"],
  email: ["email", "e-mail", "email address"],
  phone: ["phone", "mobile", "telephone", "cell", "contact number"],
  linkedin: ["linkedin", "linkedin url", "linkedin profile"],
  github: ["github", "github url", "github profile"],
  portfolio: ["portfolio", "portfolio url", "website", "personal website"],
  location: ["location", "current location", "city", "address"],
  skills: ["skills", "skill", "technical skills", "key skills", "technologies"],
  experience: ["experience", "work experience", "employment", "summary", "about you"],
  education: ["education", "degree", "university", "college", "school"],
  company: ["current company", "company"],
  title: ["title", "job title", "current title", "position"],
  resume: ["resume", "cv", "upload", "attach", "cover letter", "paste your resume"],
};

const TEXTLIKE_INPUT_TYPES = new Set([
  "",
  "text",
  "email",
  "tel",
  "url",
  "search",
  "number",
  "date",
  "datetime-local",
  "month",
  "week",
  "time",
  "password",
]);

const IGNORE_INPUT_TYPES = new Set(["submit", "button", "hidden", "image", "reset", "range", "color"]);
const FIELD_SELECTOR = [
  "input",
  "textarea",
  "select",
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[role="textbox"]',
  '[role="combobox"]',
].join(",");

const LOG_PREFIX = "[JobAutofill][content]";
const INPAGE_ROOT_ID = "job-autofill-inpage-root";
function logInfo(message, meta) {
  if (meta !== undefined) console.info(LOG_PREFIX, message, meta);
  else console.info(LOG_PREFIX, message);
}
function logWarn(message, meta) {
  if (meta !== undefined) console.warn(LOG_PREFIX, message, meta);
  else console.warn(LOG_PREFIX, message);
}

function normalizeKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getText(el) {
  if (!el) return "";
  return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
}

function isVisible(el) {
  if (!el || !el.ownerDocument || !el.isConnected) return false;
  if (el.getAttribute("aria-hidden") === "true" || el.hidden) return false;

  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (!style) return false;
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
  if (el.getClientRects().length === 0) return false;
  return true;
}

function getAllRoots(doc) {
  const roots = [doc];
  const all = doc.querySelectorAll("*");
  for (const el of all) {
    if (el.shadowRoot) roots.push(el.shadowRoot);
  }
  return roots;
}

function getDocuments(includeNestedDocuments = true) {
  const docs = [];
  const queue = [document];
  const seen = new Set();
  if (!includeNestedDocuments) return [document];
  while (queue.length > 0) {
    const doc = queue.shift();
    if (!doc || seen.has(doc)) continue;
    seen.add(doc);
    docs.push(doc);

    const iframes = Array.from(doc.querySelectorAll("iframe, frame"));
    for (const frame of iframes) {
      try {
        if (frame.contentDocument) queue.push(frame.contentDocument);
      } catch (_) {
        // Ignore cross-origin frames.
      }
    }
  }
  return docs;
}

function isFillable(field) {
  if (!field || !isVisible(field)) return false;
  if (field.disabled || field.readOnly) return false;
  if (field.getAttribute("aria-disabled") === "true") return false;

  const tag = (field.tagName || "").toLowerCase();
  const role = (field.getAttribute("role") || "").toLowerCase();

  if (tag === "input") {
    const type = (field.type || "").toLowerCase();
    if (IGNORE_INPUT_TYPES.has(type)) return false;
    return true;
  }

  if (tag === "textarea" || tag === "select") return true;
  if (field.isContentEditable) return true;
  if (role === "textbox" || role === "combobox") return true;

  return false;
}

function getClosestQuestionText(field) {
  const container = field.closest(
    ".field,.form-group,.formField,.question,.application-question,.input-wrapper,.input-group,li,section,div"
  );
  if (!container) return "";
  const candidates = container.querySelectorAll("label,legend,h1,h2,h3,h4,strong,p,span");
  for (const candidate of candidates) {
    if (candidate.contains(field)) continue;
    const txt = getText(candidate);
    if (txt && txt.length <= 180) return txt;
  }
  return "";
}

function getLabelText(field) {
  const doc = field.ownerDocument || document;

  if (field.id) {
    try {
      const label = doc.querySelector(`label[for="${CSS.escape(field.id)}"]`);
      if (label) {
        const txt = getText(label);
        if (txt) return txt;
      }
    } catch (_) {
      // Ignore invalid selectors.
    }
  }

  const parentLabel = field.closest("label");
  if (parentLabel) {
    const clone = parentLabel.cloneNode(true);
    const controls = clone.querySelectorAll(FIELD_SELECTOR);
    controls.forEach((el) => el.remove());
    const txt = getText(clone);
    if (txt) return txt;
  }

  const ariaLabel = field.getAttribute("aria-label");
  if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

  const labelledBy = field.getAttribute("aria-labelledby");
  if (labelledBy) {
    const ids = labelledBy.split(/\s+/).filter(Boolean);
    const txt = ids
      .map((id) => {
        const el = doc.getElementById(id);
        return el ? getText(el) : "";
      })
      .filter(Boolean)
      .join(" ");
    if (txt) return txt;
  }

  const placeholder = field.getAttribute("placeholder");
  if (placeholder && placeholder.trim()) return placeholder.trim();

  const questionText = getClosestQuestionText(field);
  if (questionText) return questionText;

  const name = field.getAttribute("name");
  if (name && name.trim()) return name.trim();
  const id = field.getAttribute("id");
  if (id && id.trim()) return id.trim();
  return "";
}

function getFieldMeta(field) {
  const tag = (field.tagName || "").toLowerCase();
  const role = (field.getAttribute("role") || "").toLowerCase();
  let type = (field.type || "").toLowerCase();

  if (tag === "select") type = "select";
  if (tag === "textarea") type = "textarea";
  if (!type && field.isContentEditable) type = "contenteditable";
  if (!type && role) type = role;

  return {
    tag,
    role,
    type,
    label: getLabelText(field),
    name: field.getAttribute("name") || "",
    id: field.getAttribute("id") || "",
    placeholder: field.getAttribute("placeholder") || "",
    required: !!field.required || field.getAttribute("aria-required") === "true",
  };
}

function getFillableFields(includeNestedDocuments = true) {
  const out = [];
  const seen = new Set();
  const docs = getDocuments(includeNestedDocuments);

  for (const doc of docs) {
    const roots = getAllRoots(doc);
    for (const root of roots) {
      const candidates = Array.from(root.querySelectorAll(FIELD_SELECTOR));
      for (const el of candidates) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (isFillable(el)) out.push(el);
      }
    }
  }

  return out;
}

function dispatchFrameworkEvents(field) {
  field.dispatchEvent(new Event("focus", { bubbles: true }));

  try {
    field.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText" }));
  } catch (_) {
    field.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  }

  field.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  field.dispatchEvent(new Event("blur", { bubbles: true }));
}

function focusWithoutScroll(field) {
  try {
    field.focus({ preventScroll: true });
    return;
  } catch (_) {
    // Fallback for older browsers.
  }
  const doc = field.ownerDocument || document;
  const view = doc.defaultView || window;
  const x = view.scrollX;
  const y = view.scrollY;
  field.focus();
  view.scrollTo(x, y);
}

function setNativeValue(field, nextValue) {
  const value = String(nextValue ?? "");
  const tag = (field.tagName || "").toLowerCase();

  if (field.isContentEditable || tag === "div" || tag === "span") {
    focusWithoutScroll(field);
    field.textContent = value;
    dispatchFrameworkEvents(field);
    return true;
  }

  if (tag === "select") {
    const valStr = normalizeKey(value);
    const options = Array.from(field.options || []).filter(opt => {
      // Skip placeholder options like "Select...", "Choose...", empty options
      const optText = normalizeKey(opt.text);
      const optValue = normalizeKey(opt.value);
      return optValue !== "" && 
             !optText.startsWith("select") && 
             !optText.startsWith("choose") && 
             !optText.startsWith("pick");
    });
    
    if (options.length === 0) {
      logWarn("Select dropdown has no valid options", {
        field: field.name || field.id || field.placeholder
      });
      return false;
    }
    
    // Try exact match first (case-insensitive)
    let match = options.find((opt) => 
      String(opt.value).toLowerCase() === value.toLowerCase() ||
      opt.text.toLowerCase() === value.toLowerCase()
    );
    
    // Special handling for Yes/No questions
    if (!match && (valStr === "yes" || valStr === "no" || valStr === "none")) {
      match = options.find((opt) => {
        const optText = normalizeKey(opt.text);
        const optValue = normalizeKey(opt.value);
        return optText === valStr || optValue === valStr;
      });
    }
    
    // Try normalized text/value match
    if (!match) {
      match = options.find((opt) => normalizeKey(opt.text) === valStr || normalizeKey(opt.value) === valStr);
    }
    
    // Try partial contains match (both ways)
    if (!match) {
      match = options.find((opt) => {
        const optText = normalizeKey(opt.text);
        const optValue = normalizeKey(opt.value);
        return optText.includes(valStr) || valStr.includes(optText) || 
               optValue.includes(valStr) || valStr.includes(optValue);
      });
    }
    
    // Try first word match (for cases like "Male" matching "Male / पुरुष")
    if (!match && valStr) {
      const firstWord = valStr.split(/\s+/)[0];
      match = options.find((opt) => {
        const optText = normalizeKey(opt.text).split(/\s+/)[0];
        return optText === firstWord || optText.includes(firstWord) || firstWord.includes(optText);
      });
    }
    
    if (!match) {
      logWarn("Select dropdown match failed", {
        field: field.name || field.id || field.placeholder,
        value,
        availableOptions: options.map(opt => ({ text: opt.text, value: opt.value })).slice(0, 10)
      });
      return false;
    }
    
    field.value = match.value;
    dispatchFrameworkEvents(field);
    logInfo("Select dropdown filled", {
      field: field.name || field.id,
      matchedOption: { text: match.text, value: match.value }
    });
    return true;
  }

  if (tag === "input") {
    const inputType = (field.type || "").toLowerCase();
    if (inputType === "checkbox") {
      const shouldCheck = value === "true" || value === "1" || value === "yes" || value === "on";
      field.checked = shouldCheck;
      dispatchFrameworkEvents(field);
      return true;
    }
    if (inputType === "radio") {
      const own = normalizeKey(field.value);
      const wanted = normalizeKey(value);
      if (own && wanted && own !== wanted) return false;
      field.checked = true;
      dispatchFrameworkEvents(field);
      return true;
    }

    const proto = Object.getPrototypeOf(field);
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor?.set) descriptor.set.call(field, value);
    else field.value = value;
    dispatchFrameworkEvents(field);
    return true;
  }

  if (tag === "textarea") {
    const proto = Object.getPrototypeOf(field);
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor?.set) descriptor.set.call(field, value);
    else field.value = value;
    dispatchFrameworkEvents(field);
    return true;
  }

  const role = (field.getAttribute("role") || "").toLowerCase();
  if (role === "textbox" || role === "combobox") {
    focusWithoutScroll(field);
    field.textContent = value;
    dispatchFrameworkEvents(field);
    return true;
  }

  return false;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fillFileInput(field, resumeData) {
  if (!resumeData?.buffer) return false;
  const blob = new Blob([new Uint8Array(resumeData.buffer)], { type: "application/pdf" });
  const file = new File([blob], resumeData.name || "resume.pdf", { type: "application/pdf" });
  const dt = new DataTransfer();
  dt.items.add(file);
  field.files = dt.files;
  dispatchFrameworkEvents(field);
  return true;
}

function scrapeFields(options = {}) {
  const includeNestedDocuments = options.scope !== "current_document";
  logInfo("Starting DOM scrape for fillable fields");
  const fillable = getFillableFields(includeNestedDocuments);
  const fields = fillable.map((el, index) => {
    const meta = getFieldMeta(el);
    const options =
      meta.tag === "select"
        ? Array.from(el.options || [])
            .map((o) => (o.text || "").trim())
            .filter(Boolean)
        : null;

    return {
      index,
      label: meta.label || null,
      name: meta.name || null,
      id: meta.id || null,
      placeholder: meta.placeholder || null,
      required: meta.required,
      type: meta.type || null,
      tag: meta.tag || null,
      role: meta.role || null,
      options,
    };
  });
  const preview = fields.slice(0, 15).map((f) => ({
    index: f.index,
    type: f.type,
    label: f.label,
    id: f.id,
    name: f.name,
    required: f.required,
  }));
  logInfo("DOM scrape completed", {
    totalFields: fields.length,
    requiredFields: fields.filter((f) => f.required).length,
    preview,
  });
  return { fields };
}

function isEmptyField(field) {
  const tag = (field.tagName || "").toLowerCase();
  if (field.isContentEditable) return !normalizeKey(getText(field));
  if (tag === "input") {
    const type = (field.type || "").toLowerCase();
    if (type === "checkbox" || type === "radio") return !field.checked;
    return !String(field.value || "").trim();
  }
  if (tag === "textarea") return !String(field.value || "").trim();
  if (tag === "select") return !String(field.value || "").trim();
  return !normalizeKey(getText(field));
}

function getFieldKeys(meta) {
  const sources = [
    meta.label,
    meta.name,
    meta.id,
    meta.placeholder,
    meta.type,
    meta.role,
    meta.tag,
  ].filter(Boolean);
  return sources.map((s) => normalizeKey(s)).filter(Boolean);
}

function pickRuleBasedValue(meta, profile, customAnswers) {
  const keys = getFieldKeys(meta);
  const allText = keys.join(" ");

  const customEntries = Object.entries(customAnswers || {});
  for (const [question, answer] of customEntries) {
    const normQ = normalizeKey(question);
    if (!normQ || !answer) continue;
    if (keys.includes(normQ) || allText.includes(normQ) || normQ.includes(allText)) return answer;
  }

  for (const [profileKey, aliases] of Object.entries(FIELD_MAP)) {
    if (!profile?.[profileKey]) continue;
    const match = aliases.some((alias) => {
      const normAlias = normalizeKey(alias);
      return keys.includes(normAlias) || allText.includes(normAlias);
    });
    if (match) return profile[profileKey];
  }

  if (meta.tag === "input" && TEXTLIKE_INPUT_TYPES.has(meta.type)) {
    if (meta.type === "email" && profile?.email) return profile.email;
    if (meta.type === "tel" && profile?.phone) return profile.phone;
    if (meta.type === "url") {
      if (allText.includes("linkedin") && profile?.linkedin) return profile.linkedin;
      if (allText.includes("github") && profile?.github) return profile.github;
      if (profile?.portfolio) return profile.portfolio;
    }
  }

  if (meta.tag === "textarea" && profile?.experience) {
    if (allText.includes("experience") || allText.includes("summary") || allText.includes("about")) {
      return profile.experience;
    }
  }

  return null;
}

async function getResumeFromBackground() {
  try {
    const res = await chrome.runtime.sendMessage({ type: "GET_RESUME" });
    if (res?.ok) return res.data || null;
  } catch (_) {
    // Ignore resume retrieval errors for non-file fields.
  }
  return null;
}

async function fillWithValues(payload) {
  const includeNestedDocuments = payload.scope !== "current_document";
  const { values = {}, resumeData, onProgress } = payload;
  logInfo("Starting mapped fill", { providedValues: Object.keys(values).length });
  const fillable = getFillableFields(includeNestedDocuments);
  const effectiveResumeData = resumeData || (await getResumeFromBackground());
  const fillDelay = 100 + Math.floor(Math.random() * 80);
  let filledCount = 0;
  let resumeUploadCount = 0;

  for (let i = 0; i < fillable.length; i++) {
    const field = fillable[i];
    const id = field.getAttribute("id");
    const meta = getFieldMeta(field);
    let val;
    
    // Extract value from mapping object if it exists
    if (id && values[id] !== undefined) {
      val = typeof values[id] === 'object' && values[id] !== null ? values[id].value : values[id];
    } else if (values[i] !== undefined) {
      val = typeof values[i] === 'object' && values[i] !== null ? values[i].value : values[i];
    }

    if ((field.type || "").toLowerCase() === "file") {
      const fieldKeysText = getFieldKeys(meta).join(" ");
      const looksLikeResumeField = fieldKeysText.includes("resume") || fieldKeysText.includes("cv");
      const shouldUploadResume = val === "RESUME_FILE" || looksLikeResumeField;
      if (shouldUploadResume && effectiveResumeData) {
        await fillFileInput(field, effectiveResumeData);
        resumeUploadCount += 1;
        logInfo("Filled resume field", { index: i, label: meta.label });
        await delay(fillDelay);
      } else if (shouldUploadResume) {
        logWarn("Resume field found but no resume data available", {
          index: i,
          id: id || null,
          label: meta.label || null,
        });
      }
      continue;
    }

    if (val === undefined || val === null || val === "") continue;

    const success = setNativeValue(field, val);
    if (success) {
      filledCount += 1;
      logInfo("Filled field", { index: i, label: meta.label, value: String(val).substring(0, 50) });
    }
    await delay(fillDelay);
  }
  logInfo("Mapped fill completed", {
    totalFillable: fillable.length,
    textFieldsFilled: filledCount,
    resumeUploads: resumeUploadCount,
  });
  return { filledCount, resumeUploadCount };
}

async function fillFormRuleBased(payload = {}) {
  const includeNestedDocuments = payload.scope !== "current_document";
  logInfo("Starting rule-based fill");
  const [{ profile = {}, customAnswers = {} }, resumeData] = await Promise.all([
    chrome.storage.local.get(["profile", "customAnswers"]),
    getResumeFromBackground(),
  ]);

  const fillable = getFillableFields(includeNestedDocuments);
  const fillDelay = 140 + Math.floor(Math.random() * 120);
  let filledCount = 0;
  let resumeUploadCount = 0;

  for (const field of fillable) {
    if (!isEmptyField(field)) continue;

    const meta = getFieldMeta(field);
    if (meta.type === "file") {
      const shouldUseResume = getFieldKeys(meta).join(" ").includes("resume");
      if (shouldUseResume && resumeData) {
        const ok = await fillFileInput(field, resumeData);
        if (ok) {
          filledCount += 1;
          resumeUploadCount += 1;
        }
      }
      await delay(fillDelay);
      continue;
    }

    const val = pickRuleBasedValue(meta, profile, customAnswers);
    if (!val) continue;

    const ok = setNativeValue(field, val);
    if (ok) {
      filledCount += 1;
      await delay(fillDelay);
    }
  }

  logInfo("Rule-based fill completed", {
    totalFillable: fillable.length,
    totalFilled: filledCount,
    resumeUploads: resumeUploadCount,
  });
  return { filledCount };
}

function isCareerPage(urlStr = window.location.href) {
  const url = String(urlStr || "").toLowerCase();
  return (
    url.includes("careers") ||
    url.includes("jobs.") ||
    url.includes("greenhouse.io") ||
    url.includes("lever.co") ||
    url.includes("myworkdayjobs.com") ||
    url.includes("workday.com") ||
    url.includes("smartrecruiters.com") ||
    url.includes("icims.com")
  );
}

async function getApiBase() {
  try {
    const data = await chrome.storage.local.get(["apiBase"]);
    return data.apiBase || "http://localhost:8000/api/v1";
  } catch (_) {
    return "http://localhost:8000/api/v1";
  }
}

async function getAutofillContextFromApi() {
  const apiBase = await getApiBase();
  const res = await fetch(`${apiBase}/autofill/data`);
  if (!res.ok) {
    throw new Error(`Profile load failed (${res.status})`);
  }
  const data = await res.json();
  return {
    profile: data.profile || {},
    customAnswers: data.custom_answers || {},
    resumeText: data.resume_text || "",
  };
}

async function fetchMappingsFromApi(fields, context) {
  const apiBase = await getApiBase();
  const mapRes = await fetch(`${apiBase}/form-fields/map`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: fields.map((field) => ({ ...field, id: null })),
      profile: context.profile,
      custom_answers: context.customAnswers,
      resume_text: context.resumeText,
    }),
  });
  if (!mapRes.ok) {
    throw new Error(`AI mapping failed (${mapRes.status})`);
  }
  const data = await mapRes.json();
  return data.mappings || {};
}

function mountInPageUI() {
  if (document.getElementById(INPAGE_ROOT_ID)) {
    // Already exists, just show it
    const root = document.getElementById(INPAGE_ROOT_ID);
    root.classList.remove("collapsed");
    return;
  }
  
  const root = document.createElement("div");
  root.id = INPAGE_ROOT_ID;
  root.innerHTML = `
    <style>
      #${INPAGE_ROOT_ID} {
        all: initial;
        position: fixed;
        right: 20px;
        top: 80px;
        width: 380px;
        max-height: 560px;
        z-index: 2147483647;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #1a1a1a;
        box-sizing: border-box;
      }
      #${INPAGE_ROOT_ID} * { box-sizing: border-box; }
      #${INPAGE_ROOT_ID} .ja-card {
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.12);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        max-height: 520px;
      }
      #${INPAGE_ROOT_ID} .ja-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 14px;
        background: #fff;
        border-bottom: 1px solid #e5e7eb;
        cursor: move;
        user-select: none;
      }
      #${INPAGE_ROOT_ID} .ja-logo-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      #${INPAGE_ROOT_ID} .ja-logo-icon {
        width: 24px;
        height: 24px;
        background: linear-gradient(135deg, #38bdf8 0%, #0ea5e9 100%);
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: 14px;
        font-weight: 700;
      }
      #${INPAGE_ROOT_ID} .ja-title {
        font-size: 16px;
        font-weight: 700;
        color: #111;
        margin: 0;
      }
      #${INPAGE_ROOT_ID} .ja-head-actions {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      #${INPAGE_ROOT_ID} .ja-head-btn {
        background: none;
        border: none;
        color: #6b7280;
        font-size: 12px;
        padding: 4px 8px;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 4px;
      }
      #${INPAGE_ROOT_ID} .ja-head-btn:hover { color: #111; }
      #${INPAGE_ROOT_ID} .ja-close {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        padding: 0;
        justify-content: center;
        font-size: 18px;
      }
      #${INPAGE_ROOT_ID} .ja-tabs {
        display: flex;
        padding: 0 10px 0 14px;
        gap: 4px;
        border-bottom: 1px solid #e5e7eb;
        background: #fafafa;
      }
      #${INPAGE_ROOT_ID} .ja-tab {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 10px 12px;
        font-size: 13px;
        font-weight: 500;
        color: #6b7280;
        background: none;
        border: none;
        border-bottom: 2px solid transparent;
        margin-bottom: -1px;
        cursor: pointer;
      }
      #${INPAGE_ROOT_ID} .ja-tab:hover { color: #374151; }
      #${INPAGE_ROOT_ID} .ja-tab.active {
        color: #0ea5e9;
        background: rgba(14, 165, 233, 0.08);
        border-bottom-color: #0ea5e9;
      }
      #${INPAGE_ROOT_ID} .ja-tab svg { width: 16px; height: 16px; flex-shrink: 0; }
      #${INPAGE_ROOT_ID} .ja-body {
        padding: 14px;
        overflow-y: auto;
        flex: 1;
      }
      #${INPAGE_ROOT_ID} .ja-panel { display: none; }
      #${INPAGE_ROOT_ID} .ja-panel.active { display: block; }
      #${INPAGE_ROOT_ID} .ja-autofill-box {
        background: linear-gradient(135deg, #1d4ed8 0%, #2563eb 50%, #3b82f6 100%);
        border-radius: 10px;
        padding: 14px 16px;
        color: #fff;
        margin-bottom: 12px;
      }
      #${INPAGE_ROOT_ID} .ja-autofill-box h3 {
        margin: 0 0 6px 0;
        font-size: 14px;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      #${INPAGE_ROOT_ID} .ja-autofill-box p {
        margin: 0 0 12px 0;
        font-size: 13px;
        opacity: 0.95;
      }
      #${INPAGE_ROOT_ID} .ja-autofill-box .ja-status { color: rgba(255,255,255,0.95); margin-bottom: 8px; min-height: 18px; font-size: 13px; }
      #${INPAGE_ROOT_ID} .ja-autofill-box .ja-status.loading { color: #fef08a; }
      #${INPAGE_ROOT_ID} .ja-autofill-box .ja-status.success { color: #86efac; font-weight: 600; }
      #${INPAGE_ROOT_ID} .ja-autofill-box .ja-status.error { color: #fca5a5; font-weight: 600; }
      #${INPAGE_ROOT_ID} .ja-progress {
        width: 100%;
        height: 4px;
        background: rgba(255,255,255,0.3);
        border-radius: 2px;
        margin-bottom: 10px;
        overflow: hidden;
      }
      #${INPAGE_ROOT_ID} .ja-progress-bar {
        height: 100%;
        width: 0%;
        background: #fff;
        transition: width 0.3s ease;
      }
      #${INPAGE_ROOT_ID} .ja-action {
        width: 100%;
        padding: 10px 16px;
        background: #fff;
        color: #2563eb;
        border: none;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
      }
      #${INPAGE_ROOT_ID} .ja-action:hover { background: #f0fdfa; }
      #${INPAGE_ROOT_ID} .ja-action:disabled { opacity: 0.6; cursor: not-allowed; }
      #${INPAGE_ROOT_ID} .ja-footer-links {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px solid #e5e7eb;
      }
      #${INPAGE_ROOT_ID} .ja-footer-link {
        background: none;
        border: none;
        color: #0ea5e9;
        font-size: 13px;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0;
      }
      #${INPAGE_ROOT_ID} .ja-footer-link:hover { text-decoration: underline; }
      #${INPAGE_ROOT_ID} .ja-keywords-section { margin-bottom: 12px; }
      #${INPAGE_ROOT_ID} .ja-keywords-section label {
        display: block;
        font-size: 12px;
        font-weight: 600;
        color: #374151;
        margin-bottom: 6px;
      }
      #${INPAGE_ROOT_ID} .ja-resume-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        background: #f9fafb;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        margin-bottom: 10px;
      }
      #${INPAGE_ROOT_ID} .ja-resume-row span { flex: 1; font-size: 13px; color: #374151; }
      #${INPAGE_ROOT_ID} .ja-resume-row button {
        background: none;
        border: none;
        color: #0ea5e9;
        cursor: pointer;
        padding: 4px;
      }
      #${INPAGE_ROOT_ID} .ja-tailor-btn {
        width: 100%;
        padding: 10px;
        background: #e0f2fe;
        color: #0369a1;
        border: none;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        margin-bottom: 12px;
      }
      #${INPAGE_ROOT_ID} .ja-tailor-btn:hover { background: #bae6fd; }
      #${INPAGE_ROOT_ID} .ja-keyword-card {
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 10px;
        padding: 12px 14px;
        margin-bottom: 12px;
      }
      #${INPAGE_ROOT_ID} .ja-keyword-card h4 {
        margin: 0 0 8px 0;
        font-size: 13px;
        font-weight: 600;
        color: #111;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      #${INPAGE_ROOT_ID} .ja-keyword-card .ja-score-text { font-size: 12px; color: #6b7280; margin-bottom: 8px; }
      #${INPAGE_ROOT_ID} .ja-keyword-list {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 10px;
        font-size: 12px;
      }
      #${INPAGE_ROOT_ID} .ja-kw-matched { color: #2563eb; }
      #${INPAGE_ROOT_ID} .ja-kw-unmatched { color: #6b7280; }
      /* High/Low Priority sections - light blue bg (HireMateAI theme) */
      #${INPAGE_ROOT_ID} .ja-kw-priority-section {
        margin-bottom: 14px;
        background: rgba(96, 165, 250, 0.04);
        border: 1px solid #C5CAD1;
        border-radius: 10px;
        overflow: hidden;
      }
      #${INPAGE_ROOT_ID} .ja-kw-priority-section:last-child { margin-bottom: 0; }
      #${INPAGE_ROOT_ID} .ja-kw-priority-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        background: rgba(96, 165, 250, 0.08);
        border-bottom: 1px solid #C5CAD1;
      }
      #${INPAGE_ROOT_ID} .ja-kw-priority-title {
        font-size: 13px;
        font-weight: 600;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 4px;
      }
      #${INPAGE_ROOT_ID} .ja-kw-priority-count {
        font-size: 13px;
        font-weight: 600;
        color: #2563eb;
      }
      #${INPAGE_ROOT_ID} .ja-kw-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px 14px;
        font-size: 12px;
        padding: 12px 14px;
      }
      #${INPAGE_ROOT_ID} .ja-kw-item {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      #${INPAGE_ROOT_ID} .ja-kw-check {
        width: 16px;
        height: 16px;
        border-radius: 3px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: 10px;
        font-weight: bold;
      }
      #${INPAGE_ROOT_ID} .ja-kw-check.ja-matched {
        background: #2563eb;
      }
      #${INPAGE_ROOT_ID} .ja-kw-check.ja-unmatched {
        background: #6b7280;
      }
      #${INPAGE_ROOT_ID} .ja-profile-cards {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-bottom: 12px;
      }
      #${INPAGE_ROOT_ID} .ja-profile-card {
        background: #f9fafb;
        border: 1px solid #e5e7eb;
        border-radius: 10px;
        padding: 12px;
        cursor: pointer;
      }
      #${INPAGE_ROOT_ID} .ja-profile-card:hover { background: #f3f4f6; }
      #${INPAGE_ROOT_ID} .ja-profile-card h4 { margin: 0 0 4px 0; font-size: 13px; color: #111; }
      #${INPAGE_ROOT_ID} .ja-profile-card p { margin: 0; font-size: 11px; color: #6b7280; }
      #${INPAGE_ROOT_ID} .ja-copy-tip {
        background: #e0f2fe;
        color: #0369a1;
        padding: 10px 12px;
        border-radius: 8px;
        font-size: 12px;
        margin-bottom: 12px;
      }
      #${INPAGE_ROOT_ID} .ja-profile-section {
        padding: 10px 0;
        border-bottom: 1px solid #e5e7eb;
      }
      #${INPAGE_ROOT_ID} .ja-profile-section:last-child { border-bottom: none; }
      #${INPAGE_ROOT_ID} .ja-profile-section h4 { margin: 0 0 6px 0; font-size: 12px; font-weight: 600; color: #374151; }
      #${INPAGE_ROOT_ID} .ja-profile-section .ja-value { font-size: 13px; color: #111; }
      #${INPAGE_ROOT_ID}.collapsed .ja-card { display: none; }
      #${INPAGE_ROOT_ID} .ja-mini {
        display: none;
        position: fixed;
        top: 50%;
        right: 20px;
        transform: translateY(-50%);
        width: 56px;
        height: 56px;
        background: linear-gradient(135deg, #2563eb 0%, #3b82f6 100%);
        color: white;
        border: none;
        border-radius: 50%;
        font-size: 24px;
        cursor: pointer;
        box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
        align-items: center;
        justify-content: center;
        transition: transform 0.2s;
      }
      #${INPAGE_ROOT_ID} .ja-mini:hover { transform: translateY(-50%) scale(1.1); }
      #${INPAGE_ROOT_ID}.collapsed .ja-mini { display: flex; }
    </style>
    <div class="ja-card">
      <div class="ja-head" id="ja-drag-handle">
        <div class="ja-logo-wrap">
          <div class="ja-logo-icon">H</div>
          <span class="ja-title">HireMate</span>
        </div>
        <div class="ja-head-actions">

          <button type="button" class="ja-close ja-head-btn" id="ja-close" title="Close">×</button>
        </div>
      </div>
      <div class="ja-tabs">
        <button type="button" class="ja-tab active" data-tab="autofill" id="ja-tab-autofill">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19l7-7 3 3-7 7-3-3z M4 4l7 7 3 3"/></svg>
          Autofill
        </button>
        <button type="button" class="ja-tab" data-tab="keywords">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          Keywords Score
        </button>
        <button type="button" class="ja-tab" data-tab="profile">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
          Profile
        </button>
      </div>
      <div class="ja-body">
        <div class="ja-panel active" id="ja-panel-autofill">
          <div class="ja-autofill-box">
            <h3>Autofill this job application!</h3>
            <p class="ja-status" id="ja-status">You have saved <strong>0 minutes</strong> by autofilling so far</p>
            <div class="ja-progress"><div class="ja-progress-bar" id="ja-progress"></div></div>
            <button type="button" class="ja-action" id="ja-run">Autofill this page</button>
          </div>
          <div class="ja-footer-links">
            <button type="button" class="ja-footer-link">Save Job Instead</button>
            <button type="button" class="ja-footer-link">Get referrals →</button>
          </div>
        </div>
        <div class="ja-panel" id="ja-panel-keywords">
          <div class="ja-keywords-section">
            <label>Resume</label>
            <div class="ja-resume-row">
              <span>Default resume</span>
              <button type="button" title="Change">›</button>
              <button type="button" title="Preview">Preview</button>
            </div>
            <p style="font-size:11px;color:#9ca3af;margin:0 0 8px 0;">Bold % indicates keyword coverage.</p>
            <button type="button" class="ja-tailor-btn">Tailor Resume</button>
          </div>
          <div class="ja-keyword-card">
            <h4>Keyword Match – Needs Work</h4>
            <p class="ja-score-text">Your resume has <strong>9 out of 24 (38%)</strong> keywords that appear in the job description.</p>
            <p style="font-size:11px;background:#fef9c3;padding:6px 8px;border-radius:6px;margin:0 0 12px 0;">Try to get your score above <strong>70%</strong> to increase your chances!</p>
            <div class="ja-kw-priority-section">
              <div class="ja-kw-priority-header">
                <span class="ja-kw-priority-title">High Priority Keywords ?</span>
                <span class="ja-kw-priority-count">8/20</span>
              </div>
              <div class="ja-kw-grid">
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">Angular</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">MongoDB</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">JSON</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">JavaScript</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">Bootstrap</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">ReactJS</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">Python</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">XML</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">Apigee</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">Cassandra</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">HBase</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">NoSQL</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">C#</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">HTML</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">Spring</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">DOM</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">jQuery</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">ZeroMQ</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">Java</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">Ruby</span></div>
              </div>
            </div>
            <div class="ja-kw-priority-section">
              <div class="ja-kw-priority-header">
                <span class="ja-kw-priority-title">Low Priority Keywords ?</span>
                <span class="ja-kw-priority-count">1/4</span>
              </div>
              <div class="ja-kw-grid">
                <div class="ja-kw-item"><span class="ja-kw-check ja-matched">✓</span><span class="ja-kw-matched">API</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">user interface</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">machine learning</span></div>
                <div class="ja-kw-item"><span class="ja-kw-check ja-unmatched">✓</span><span class="ja-kw-unmatched">customer engagement</span></div>
              </div>
            </div>
          </div>
        </div>
        <div class="ja-panel" id="ja-panel-profile">
          <div class="ja-profile-cards">
            <div class="ja-profile-card"><h4>Job Matches</h4><p>Fill out my preferences →</p></div>
            <div class="ja-profile-card"><h4>Job Tracker</h4><p>Add your first job! →</p></div>
          </div>
          <div class="ja-copy-tip">Click any block of text below to copy it! Reference your profile to fill out your application.</div>
          <div class="ja-profile-section">
            <h4>Personal Information</h4>
            <p class="ja-value">Add your profile in settings</p>
          </div>
          <div class="ja-profile-section">
            <h4>Education</h4>
            <p class="ja-value">No education provided.</p>
          </div>
          <div class="ja-profile-section">
            <h4>Experience</h4>
            <p class="ja-value">No experience provided.</p>
          </div>
        </div>
      </div>
    </div>
    <button class="ja-mini" id="ja-open">S</button>
  `;
  document.documentElement.appendChild(root);

  const statusEl = root.querySelector("#ja-status");
  const progressBar = root.querySelector("#ja-progress");
  const runBtn = root.querySelector("#ja-run");
  const closeBtn = root.querySelector("#ja-close");
  const openBtn = root.querySelector("#ja-open");
  const dragHandle = root.querySelector("#ja-drag-handle");

  // Tab switching
  root.querySelectorAll(".ja-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      root.querySelectorAll(".ja-tab").forEach((t) => t.classList.remove("active"));
      root.querySelectorAll(".ja-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      const panel = root.querySelector("#ja-panel-" + tab.dataset.tab);
      if (panel) panel.classList.add("active");
    });
  });

  const setStatus = (text, type = "") => {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = `ja-status ${type}`.trim();
  };

  const setProgress = (percent) => {
    if (progressBar) progressBar.style.width = `${percent}%`;
  };

  // Dragging (vertical only, stays on right side)
  let isDragging = false;
  let dragStartY = 0;
  let initialTop = 80;

  dragHandle?.addEventListener("mousedown", (e) => {
    if (e.target.closest('button')) return;
    isDragging = true;
    dragStartY = e.clientY;
    initialTop = parseInt(root.style.top) || 80;
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    e.preventDefault();
    
    const deltaY = e.clientY - dragStartY;
    let newTop = initialTop + deltaY;
    
    // Keep within viewport (vertical only)
    const maxY = window.innerHeight - root.offsetHeight - 20;
    newTop = Math.max(20, Math.min(newTop, maxY));
    
    root.style.top = newTop + "px";
    // Always keep on right side
    root.style.right = "20px";
    root.style.left = "auto";
  });

  document.addEventListener("mouseup", () => {
    if (isDragging) {
      initialTop = parseInt(root.style.top) || 80;
    }
    isDragging = false;
  });

  closeBtn?.addEventListener("click", () => root.classList.add("collapsed"));
  openBtn?.addEventListener("click", () => root.classList.remove("collapsed"));

  runBtn?.addEventListener("click", async () => {
    if (!runBtn) return;
    runBtn.disabled = true;
    try {
      setStatus("Scanning fields...", "loading");
      setProgress(20);
      const { fields } = scrapeFields({ scope: "current_document" });
      if (!fields.length) throw new Error("No form fields found");

      setStatus("Loading profile...", "loading");
      setProgress(40);
      const context = await getAutofillContextFromApi();

      setStatus(`AI mapping ${fields.length} fields...`, "loading");
      setProgress(60);
      const mappings = await fetchMappingsFromApi(fields, context);
      if (!Object.keys(mappings).length) throw new Error("No mapping returned");

      setStatus("Filling form...", "loading");
      setProgress(80);
      
      // Extract values from mapping objects
      const values = {};
      for (const [key, mapping] of Object.entries(mappings)) {
        values[key] = typeof mapping === 'object' && mapping !== null ? mapping.value : mapping;
      }
      
      const result = await fillWithValues({
        values: values,
        scope: "current_document",
      });
      
      setProgress(100);
      setStatus(`✓ Filled ${result.filledCount} fields!`, "success");
    } catch (err) {
      setProgress(0);
      setStatus(err?.message || "Autofill failed", "error");
      logWarn("In-page autofill failed", { error: String(err) });
    } finally {
      runBtn.disabled = false;
    }
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  logInfo("Received message", { type: msg?.type || "unknown" });
  
  if (msg.type === "SHOW_WIDGET") {
    mountInPageUI();
    const widget = document.getElementById(INPAGE_ROOT_ID);
    if (widget) {
      const card = widget.querySelector(".ja-card");
      if (card) card.classList.remove("collapsed");
    }
    sendResponse({ ok: true });
    return true;
  }
  
  if (msg.type === "SCRAPE_FIELDS") {
    try {
      sendResponse({ ok: true, ...scrapeFields(msg.payload || {}) });
    } catch (e) {
      sendResponse({ ok: false, error: String(e) });
    }
    return true;
  }

  if (msg.type === "FILL_WITH_VALUES") {
    fillWithValues(msg.payload || {})
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === "FILL_FORM") {
    fillFormRuleBased(msg.payload || {})
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
});
