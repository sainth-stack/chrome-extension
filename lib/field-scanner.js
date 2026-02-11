/**
 * Production-grade DOM field scanner with MutationObserver
 * Detects and normalizes form fields with advanced heuristics
 */

const FIELD_SELECTOR = 'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"]';
const IGNORE_INPUT_TYPES = new Set(["submit", "button", "hidden", "image", "reset"]);

/**
 * Normalize text for comparison
 */
function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Check if element is visible
 */
function isVisible(el) {
  if (!el || !el.isConnected) return false;
  if (el.getAttribute("aria-hidden") === "true" || el.hidden) return false;
  
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  if (parseFloat(style.opacity) === 0) return false;
  
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  
  return true;
}

/**
 * Check if field is fillable
 */
function isFillable(field) {
  if (!isVisible(field)) return false;
  if (field.disabled || field.readOnly) return false;
  if (field.getAttribute("aria-disabled") === "true") return false;

  const tag = field.tagName.toLowerCase();
  if (tag === "input") {
    const type = (field.type || "text").toLowerCase();
    return !IGNORE_INPUT_TYPES.has(type);
  }
  
  return tag === "textarea" || tag === "select" || field.isContentEditable;
}

/**
 * Get label text using multiple strategies
 */
function getLabelText(field) {
  // Strategy 1: <label for="id">
  if (field.id) {
    const label = document.querySelector(`label[for="${CSS.escape(field.id)}"]`);
    if (label) {
      const text = label.textContent.trim();
      if (text) return text;
    }
  }

  // Strategy 2: Parent <label>
  const parentLabel = field.closest("label");
  if (parentLabel) {
    const clone = parentLabel.cloneNode(true);
    clone.querySelectorAll(FIELD_SELECTOR).forEach(el => el.remove());
    const text = clone.textContent.trim();
    if (text) return text;
  }

  // Strategy 3: aria-label
  const ariaLabel = field.getAttribute("aria-label");
  if (ariaLabel?.trim()) return ariaLabel.trim();

  // Strategy 4: aria-labelledby
  const labelledBy = field.getAttribute("aria-labelledby");
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map(id => document.getElementById(id)?.textContent.trim())
      .filter(Boolean)
      .join(" ");
    if (text) return text;
  }

  // Strategy 5: Placeholder
  const placeholder = field.getAttribute("placeholder");
  if (placeholder?.trim()) return placeholder.trim();

  // Strategy 6: Closest container text
  const container = field.closest(".field, .form-group, .formField, .question, li, section");
  if (container) {
    const labels = container.querySelectorAll("label, legend, h1, h2, h3, h4, strong, p, span");
    for (const label of labels) {
      if (label.contains(field)) continue;
      const text = label.textContent.trim();
      if (text && text.length <= 200) return text;
    }
  }

  // Strategy 7: Name/ID as fallback
  return field.name || field.id || "";
}

/**
 * Normalize a single field into standard format
 */
function normalizeField(field, index) {
  const tag = field.tagName.toLowerCase();
  let type = (field.type || "text").toLowerCase();
  
  if (tag === "select") type = "select";
  if (tag === "textarea") type = "textarea";
  if (field.isContentEditable) type = "contenteditable";

  const label = getLabelText(field);
  const normalizedLabel = normalize(label);

  return {
    index,
    id: field.id || null,
    name: field.name || null,
    label,
    normalizedLabel,
    type,
    tag,
    required: !!field.required || field.getAttribute("aria-required") === "true",
    placeholder: field.getAttribute("placeholder") || null,
    options: tag === "select" ? Array.from(field.options).map(o => o.text.trim()) : null,
    element: field, // Keep reference for filling
  };
}

/**
 * Scan DOM for all fillable fields
 */
function scanFields() {
  const fields = [];
  const seen = new Set();
  
  // Scan all shadow roots
  const roots = [document];
  document.querySelectorAll("*").forEach(el => {
    if (el.shadowRoot) roots.push(el.shadowRoot);
  });

  roots.forEach(root => {
    root.querySelectorAll(FIELD_SELECTOR).forEach((field, idx) => {
      if (seen.has(field)) return;
      seen.add(field);
      
      if (isFillable(field)) {
        fields.push(normalizeField(field, fields.length));
      }
    });
  });

  return fields;
}

/**
 * Create MutationObserver to watch for DOM changes
 */
function createFieldObserver(callback) {
  let debounceTimer = null;
  
  const observer = new MutationObserver(() => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const fields = scanFields();
      callback(fields);
    }, 300); // Debounce 300ms
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: false,
  });

  return observer;
}

/**
 * Export API
 */
export const FieldScanner = {
  scan: scanFields,
  createObserver: createFieldObserver,
  normalize,
  isVisible,
  isFillable,
};
