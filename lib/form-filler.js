/**
 * Production-grade form filler for React/Next.js and vanilla sites
 * Handles framework-specific event dispatching and edge cases
 */

/**
 * Dispatch all necessary events for React/Vue/Angular detection
 */
function dispatchAllEvents(element) {
  // Focus event
  element.dispatchEvent(new Event("focus", { bubbles: true }));
  
  // Input event (React requires InputEvent, not Event)
  try {
    element.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        composed: true,
        inputType: "insertText",
        data: element.value,
      })
    );
  } catch (e) {
    // Fallback for older browsers
    element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  }
  
  // Change event
  element.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  
  // Blur event
  element.dispatchEvent(new Event("blur", { bubbles: true }));
  
  // Key events (some frameworks listen to these)
  element.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
  element.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
}

/**
 * Set value on React/Next.js input fields
 * React stores value in internal fiber properties
 */
function setReactValue(element, value) {
  // Try to find React internal instance
  const keys = Object.keys(element);
  const reactKey = keys.find(k => k.startsWith("__react"));
  
  if (reactKey) {
    const internalInstance = element[reactKey];
    
    // Try to update the value via React's internal value tracker
    if (internalInstance?.memoizedProps) {
      internalInstance.memoizedProps.value = value;
    }
  }
  
  // Set native value using descriptor
  const proto = Object.getPrototypeOf(element);
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  
  if (descriptor?.set) {
    descriptor.set.call(element, value);
  } else {
    element.value = value;
  }
  
  // Dispatch events
  dispatchAllEvents(element);
}

/**
 * Fill text input or textarea
 */
function fillTextInput(element, value) {
  if (!value && value !== 0) return false;
  
  const stringValue = String(value);
  
  // Use React-specific setter if possible
  setReactValue(element, stringValue);
  
  return true;
}

/**
 * Fill select dropdown
 */
function fillSelect(element, value) {
  if (!value) return false;
  
  const stringValue = String(value).toLowerCase().trim();
  const options = Array.from(element.options);
  
  // Skip placeholder options
  const validOptions = options.filter(opt => {
    const text = opt.text.toLowerCase().trim();
    const val = opt.value.toLowerCase().trim();
    return val && !text.startsWith("select") && !text.startsWith("choose");
  });
  
  if (validOptions.length === 0) return false;
  
  // Try exact match (value or text)
  let match = validOptions.find(
    opt =>
      opt.value.toLowerCase() === stringValue ||
      opt.text.toLowerCase() === stringValue
  );
  
  // Try normalized match
  if (!match) {
    match = validOptions.find(opt => {
      const text = opt.text.toLowerCase().replace(/[^a-z0-9]/g, "");
      const val = opt.value.toLowerCase().replace(/[^a-z0-9]/g, "");
      const normalized = stringValue.replace(/[^a-z0-9]/g, "");
      return text === normalized || val === normalized;
    });
  }
  
  // Try partial match
  if (!match) {
    match = validOptions.find(opt => {
      const text = opt.text.toLowerCase();
      const val = opt.value.toLowerCase();
      return text.includes(stringValue) || stringValue.includes(text) ||
             val.includes(stringValue) || stringValue.includes(val);
    });
  }
  
  if (!match) return false;
  
  element.value = match.value;
  dispatchAllEvents(element);
  
  return true;
}

/**
 * Fill checkbox
 */
function fillCheckbox(element, value) {
  const shouldCheck = 
    value === true ||
    value === "true" ||
    value === 1 ||
    value === "1" ||
    value === "yes" ||
    value === "on";
  
  element.checked = shouldCheck;
  dispatchAllEvents(element);
  
  return true;
}

/**
 * Fill radio button
 */
function fillRadio(element, value) {
  const stringValue = String(value).toLowerCase().trim();
  const elementValue = String(element.value).toLowerCase().trim();
  
  // Only check if values match
  if (elementValue === stringValue || 
      (stringValue === "yes" && elementValue === "true") ||
      (stringValue === "no" && elementValue === "false")) {
    element.checked = true;
    dispatchAllEvents(element);
    return true;
  }
  
  return false;
}

/**
 * Fill radio group by name
 */
function fillRadioGroup(name, value) {
  const radios = Array.from(document.querySelectorAll(`input[type="radio"][name="${name}"]`));
  
  for (const radio of radios) {
    if (fillRadio(radio, value)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Fill file input (for resume uploads)
 * Note: File inputs cannot be programmatically filled for security reasons
 * This function creates a DataTransfer object with the file
 */
function fillFileInput(element, file) {
  if (!(file instanceof File) && !(file instanceof Blob)) {
    console.warn("[FormFiller] File input requires File or Blob object");
    return false;
  }
  
  try {
    const dataTransfer = new DataTransfer();
    
    // Convert Blob to File if necessary
    const actualFile = file instanceof File 
      ? file 
      : new File([file], "resume.pdf", { type: file.type || "application/pdf" });
    
    dataTransfer.items.add(actualFile);
    element.files = dataTransfer.files;
    
    dispatchAllEvents(element);
    return true;
  } catch (e) {
    console.error("[FormFiller] File input fill failed:", e);
    return false;
  }
}

/**
 * Fill contenteditable element
 */
function fillContentEditable(element, value) {
  if (!value) return false;
  
  element.focus({ preventScroll: true });
  element.textContent = String(value);
  dispatchAllEvents(element);
  
  return true;
}

/**
 * Main fill function - auto-detects field type
 */
export function fillField(element, value) {
  if (!element || value === null || value === undefined) return false;
  
  const tag = element.tagName.toLowerCase();
  const type = (element.type || "text").toLowerCase();
  
  try {
    // Text inputs and textareas
    if (tag === "input" && ["text", "email", "tel", "url", "number", "date", "password"].includes(type)) {
      return fillTextInput(element, value);
    }
    
    if (tag === "textarea") {
      return fillTextInput(element, value);
    }
    
    // Select dropdown
    if (tag === "select") {
      return fillSelect(element, value);
    }
    
    // Checkbox
    if (tag === "input" && type === "checkbox") {
      return fillCheckbox(element, value);
    }
    
    // Radio
    if (tag === "input" && type === "radio") {
      if (element.name) {
        return fillRadioGroup(element.name, value);
      }
      return fillRadio(element, value);
    }
    
    // File input
    if (tag === "input" && type === "file") {
      return fillFileInput(element, value);
    }
    
    // ContentEditable
    if (element.isContentEditable) {
      return fillContentEditable(element, value);
    }
    
    return false;
  } catch (error) {
    console.error("[FormFiller] Fill error:", error);
    return false;
  }
}

/**
 * Fill multiple fields with delay
 */
export async function fillFields(fieldsMap, options = {}) {
  const {
    delay = 100,
    onProgress = null,
    preventScroll = true,
  } = options;
  
  const results = {
    total: Object.keys(fieldsMap).length,
    filled: 0,
    failed: 0,
  };
  
  let index = 0;
  
  for (const [selector, value] of Object.entries(fieldsMap)) {
    const element = document.querySelector(selector);
    
    if (element) {
      const success = fillField(element, value);
      if (success) {
        results.filled++;
      } else {
        results.failed++;
      }
    } else {
      results.failed++;
    }
    
    index++;
    
    if (onProgress) {
      onProgress({ ...results, current: index });
    }
    
    if (delay > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  return results;
}

/**
 * Edge cases and notes:
 * 
 * 1. React/Next.js:
 *    - Must use native setter via prototype descriptor
 *    - InputEvent required (not just Event)
 *    - Must dispatch both input and change events
 * 
 * 2. Vue.js:
 *    - Similar to React but more forgiving
 *    - Standard event dispatching usually works
 * 
 * 3. Angular:
 *    - Requires all event types (input, change, focus, blur)
 *    - KeyboardEvents help with some validators
 * 
 * 4. File inputs:
 *    - Cannot programmatically set files for security
 *    - DataTransfer API is the only way
 *    - Must have actual File object, not just path
 * 
 * 5. Radio groups:
 *    - Must find correct radio by matching value
 *    - Name attribute required for grouping
 * 
 * 6. Select dropdowns:
 *    - Must match option value or text
 *    - Placeholder options should be skipped
 *    - Case-insensitive matching recommended
 * 
 * 7. Shadow DOM:
 *    - Events must use composed: true
 *    - Some frameworks use shadow DOM internally
 * 
 * 8. ContentEditable:
 *    - Use textContent, not innerHTML (security)
 *    - Must focus element first
 *    - Some rich text editors need special handling
 * 
 * 9. Disabled/Readonly:
 *    - Should not attempt to fill
 *    - Check before filling
 * 
 * 10. Hidden fields:
 *     - Usually okay to fill
 *     - But visible fields should be prioritized
 */

export default {
  fillField,
  fillFields,
  fillTextInput,
  fillSelect,
  fillCheckbox,
  fillRadio,
  fillRadioGroup,
  fillFileInput,
  fillContentEditable,
};
