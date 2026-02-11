/**
 * Advanced field detection heuristics for job applications
 * Provides reusable helper functions for common field patterns
 */

/**
 * Detect resume/CV upload fields
 */
export function isResumeField(field) {
  if (field.type !== "file") return false;
  
  const text = [
    field.label,
    field.name,
    field.id,
    field.placeholder,
  ].join(" ").toLowerCase();

  return (
    text.includes("resume") ||
    text.includes("cv") ||
    text.includes("curriculum vitae") ||
    text.includes("upload") && text.includes("document")
  );
}

/**
 * Detect work authorization questions
 */
export function isWorkAuthField(field) {
  const text = field.normalizedLabel;
  
  return (
    text.includes("authorized") && text.includes("work") ||
    text.includes("work authorization") ||
    text.includes("eligible to work") ||
    text.includes("legal right to work") ||
    text.includes("require sponsorship") ||
    text.includes("visa sponsorship")
  );
}

/**
 * Detect LinkedIn URL fields
 */
export function isLinkedInField(field) {
  if (field.type !== "url" && field.type !== "text") return false;
  
  const text = field.normalizedLabel;
  return text.includes("linkedin") || text.includes("linked in");
}

/**
 * Detect GitHub URL fields
 */
export function isGitHubField(field) {
  if (field.type !== "url" && field.type !== "text") return false;
  
  const text = field.normalizedLabel;
  return text.includes("github") || text.includes("git hub");
}

/**
 * Detect portfolio/website fields
 */
export function isPortfolioField(field) {
  if (field.type !== "url" && field.type !== "text") return false;
  
  const text = field.normalizedLabel;
  return (
    text.includes("portfolio") ||
    text.includes("personal website") ||
    text.includes("website") ||
    text.includes("personal site")
  );
}

/**
 * Detect email fields
 */
export function isEmailField(field) {
  return (
    field.type === "email" ||
    field.normalizedLabel.includes("email") ||
    field.normalizedLabel.includes("e mail")
  );
}

/**
 * Detect phone fields
 */
export function isPhoneField(field) {
  return (
    field.type === "tel" ||
    field.normalizedLabel.includes("phone") ||
    field.normalizedLabel.includes("mobile") ||
    field.normalizedLabel.includes("telephone") ||
    field.normalizedLabel.includes("contact number")
  );
}

/**
 * Detect Yes/No radio/select groups
 */
export function isYesNoField(field) {
  if (field.type === "radio") {
    // Check if there's a matching radio with opposite value
    const name = field.name;
    if (!name) return false;
    
    const radios = Array.from(document.querySelectorAll(`input[type="radio"][name="${name}"]`));
    const values = radios.map(r => r.value.toLowerCase());
    return values.includes("yes") && values.includes("no");
  }

  if (field.type === "select" && field.options) {
    const normalized = field.options.map(o => o.toLowerCase().trim());
    return normalized.includes("yes") && normalized.includes("no");
  }

  return false;
}

/**
 * Detect checkbox agreement fields
 */
export function isAgreementCheckbox(field) {
  if (field.type !== "checkbox") return false;
  
  const text = field.normalizedLabel;
  return (
    text.includes("agree") ||
    text.includes("consent") ||
    text.includes("accept") ||
    text.includes("terms") ||
    text.includes("privacy policy") ||
    text.includes("acknowledge")
  );
}

/**
 * Detect name fields (first, last, full)
 */
export function isNameField(field) {
  const text = field.normalizedLabel;
  return (
    text.includes("name") ||
    text.includes("first name") ||
    text.includes("last name") ||
    text.includes("full name") ||
    text.includes("legal name")
  );
}

/**
 * Detect location/address fields
 */
export function isLocationField(field) {
  const text = field.normalizedLabel;
  return (
    text.includes("location") ||
    text.includes("city") ||
    text.includes("address") ||
    text.includes("country") ||
    text.includes("state") ||
    text.includes("zip")
  );
}

/**
 * Detect cover letter fields
 */
export function isCoverLetterField(field) {
  if (field.type !== "textarea") return false;
  
  const text = field.normalizedLabel;
  return text.includes("cover letter");
}

/**
 * Detect "why do you want to work here" fields
 */
export function isWhyWorkHereField(field) {
  if (field.type !== "textarea") return false;
  
  const text = field.normalizedLabel;
  return (
    text.includes("why") && (text.includes("work here") || text.includes("join")) ||
    text.includes("why are you interested") ||
    text.includes("motivation")
  );
}

/**
 * Detect salary expectation fields
 */
export function isSalaryField(field) {
  const text = field.normalizedLabel;
  return (
    text.includes("salary") ||
    text.includes("compensation") ||
    text.includes("expected pay") ||
    text.includes("salary expectation")
  );
}

/**
 * Detect start date fields
 */
export function isStartDateField(field) {
  const text = field.normalizedLabel;
  return (
    text.includes("start date") ||
    text.includes("when can you start") ||
    text.includes("availability") ||
    text.includes("notice period")
  );
}

/**
 * Classify field into categories
 */
export function classifyField(field) {
  const categories = [];
  
  if (isResumeField(field)) categories.push("resume");
  if (isWorkAuthField(field)) categories.push("work_auth");
  if (isLinkedInField(field)) categories.push("linkedin");
  if (isGitHubField(field)) categories.push("github");
  if (isPortfolioField(field)) categories.push("portfolio");
  if (isEmailField(field)) categories.push("email");
  if (isPhoneField(field)) categories.push("phone");
  if (isYesNoField(field)) categories.push("yes_no");
  if (isAgreementCheckbox(field)) categories.push("agreement");
  if (isNameField(field)) categories.push("name");
  if (isLocationField(field)) categories.push("location");
  if (isCoverLetterField(field)) categories.push("cover_letter");
  if (isWhyWorkHereField(field)) categories.push("why_work_here");
  if (isSalaryField(field)) categories.push("salary");
  if (isStartDateField(field)) categories.push("start_date");
  
  return categories;
}

/**
 * Get suggested value based on heuristics
 */
export function getSuggestedValue(field, profile) {
  if (!profile) return null;
  
  // Direct profile mappings
  if (isEmailField(field)) return profile.email || null;
  if (isPhoneField(field)) return profile.phone || null;
  if (isLinkedInField(field)) return profile.linkedin || null;
  if (isGitHubField(field)) return profile.github || null;
  if (isPortfolioField(field)) return profile.portfolio || null;
  if (isLocationField(field)) return profile.location || null;
  
  // Name handling
  if (isNameField(field)) {
    const text = field.normalizedLabel;
    if (text.includes("first")) return profile.firstName || null;
    if (text.includes("last")) return profile.lastName || null;
    return profile.name || profile.fullName || null;
  }
  
  // Work authorization (default Yes if not specified)
  if (isWorkAuthField(field)) {
    const text = field.normalizedLabel;
    if (text.includes("require sponsorship") || text.includes("visa")) {
      return profile.requiresSponsorship ? "Yes" : "No";
    }
    return profile.workAuthorization || "Yes";
  }
  
  // Agreement checkboxes - default true
  if (isAgreementCheckbox(field)) {
    return true;
  }
  
  // Salary
  if (isSalaryField(field)) {
    return profile.salaryExpectation || null;
  }
  
  // Start date
  if (isStartDateField(field)) {
    return profile.startDate || "Immediately";
  }
  
  return null;
}

export default {
  isResumeField,
  isWorkAuthField,
  isLinkedInField,
  isGitHubField,
  isPortfolioField,
  isEmailField,
  isPhoneField,
  isYesNoField,
  isAgreementCheckbox,
  isNameField,
  isLocationField,
  isCoverLetterField,
  isWhyWorkHereField,
  isSalaryField,
  isStartDateField,
  classifyField,
  getSuggestedValue,
};
