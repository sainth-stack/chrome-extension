/**
 * AI-powered field mapping system
 * Strict JSON output, no hallucination
 */

/**
 * System prompt for AI field mapping
 */
export const AI_MAPPING_PROMPT = `You are an AI assistant that maps job application form fields to user profile data.

**Critical Rules:**
1. NEVER hallucinate information not present in the profile
2. Return null for any field where you're not confident
3. Match field labels exactly - use them as keys in output
4. For Yes/No questions, return exactly "Yes" or "No" (not "yes", "YES", etc.)
5. For company-specific questions (e.g., "Do you know anyone at [Company]?"), return "No" unless profile explicitly mentions it
6. For work authorization, default to "Yes" only if profile contains work_authorization or similar
7. For sponsorship, default to "No" unless profile explicitly requires it
8. For agreement checkboxes, return "Yes" or "I agree"
9. Never invent company names, degree names, dates, or experience that isn't in the profile

**Output Format:**
Return ONLY a JSON object where:
- Keys are exact field labels (case-sensitive)
- Values are the mapped answer or null
- No additional text or explanation

Example:
{
  "First Name": "John",
  "Email Address": "john@example.com",
  "Are you authorized to work in the US?": "Yes",
  "Do you require visa sponsorship?": "No",
  "Why do you want to work here?": null,
  "Have you worked at Google before?": "No"
}`;

/**
 * Generate mapping request for API
 */
export function buildMappingRequest(fields, profile) {
  const fieldDescriptions = fields.map(f => ({
    label: f.label,
    type: f.type,
    required: f.required,
    options: f.options, // For select/radio
  }));

  return {
    system_prompt: AI_MAPPING_PROMPT,
    fields: fieldDescriptions,
    profile: sanitizeProfile(profile),
  };
}

/**
 * Sanitize profile to remove sensitive data
 */
function sanitizeProfile(profile) {
  const safe = { ...profile };
  
  // Remove internal IDs, passwords, etc.
  delete safe.id;
  delete safe.password;
  delete safe.passwordHash;
  delete safe.createdAt;
  delete safe.updatedAt;
  
  return safe;
}

/**
 * Parse AI response and validate
 */
export function parseAIResponse(response, fields) {
  try {
    // Parse JSON
    const mapping = typeof response === "string" 
      ? JSON.parse(response) 
      : response;
    
    // Validate structure
    if (typeof mapping !== "object" || mapping === null) {
      throw new Error("Invalid mapping format");
    }
    
    // Map back to field indices/IDs
    const result = {};
    
    for (const field of fields) {
      const value = mapping[field.label];
      
      // Skip null/undefined
      if (value === null || value === undefined) continue;
      
      // Validate value based on field type
      const validated = validateFieldValue(field, value);
      if (validated !== null) {
        result[field.id || field.index] = validated;
      }
    }
    
    return result;
  } catch (error) {
    console.error("[AI Mapper] Parse error:", error);
    return {};
  }
}

/**
 * Validate field value based on type
 */
function validateFieldValue(field, value) {
  // Null is always valid (means skip)
  if (value === null) return null;
  
  switch (field.type) {
    case "email":
      // Basic email validation
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
      return value;
    
    case "tel":
    case "phone":
      // Accept any string for phone (international formats vary)
      return String(value);
    
    case "url":
      // Basic URL validation
      if (!/^https?:\/\/.+/.test(value)) return null;
      return value;
    
    case "number":
      const num = Number(value);
      if (isNaN(num)) return null;
      return num;
    
    case "date":
      // Accept ISO format or common formats
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) && !/^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
        return null;
      }
      return value;
    
    case "select":
    case "radio":
      // Check if value matches one of the options
      if (field.options && !field.options.includes(value)) {
        // Try case-insensitive match
        const match = field.options.find(
          opt => opt.toLowerCase() === String(value).toLowerCase()
        );
        if (!match) return null;
        return match;
      }
      return value;
    
    case "checkbox":
      // Convert to boolean
      return value === true || value === "Yes" || value === "true" || value === 1;
    
    case "file":
      // File fields should not be filled by AI
      return null;
    
    default:
      // Text, textarea, etc.
      return String(value);
  }
}

/**
 * Fallback heuristic mapping (when AI fails)
 */
export function fallbackMapping(fields, profile) {
  const mapping = {};
  
  const profileMap = {
    email: ["email", "e-mail", "email address"],
    phone: ["phone", "mobile", "telephone", "cell"],
    firstName: ["first name", "given name", "fname"],
    lastName: ["last name", "family name", "surname", "lname"],
    name: ["name", "full name"],
    linkedin: ["linkedin", "linkedin url", "linkedin profile"],
    github: ["github", "github url", "github profile"],
    portfolio: ["portfolio", "website", "personal site"],
    location: ["location", "city", "address"],
    company: ["current company", "company"],
    title: ["title", "job title", "position"],
  };
  
  for (const field of fields) {
    const label = field.label.toLowerCase();
    
    // Try exact matches
    for (const [profileKey, aliases] of Object.entries(profileMap)) {
      if (aliases.some(alias => label.includes(alias))) {
        const value = profile[profileKey];
        if (value) {
          mapping[field.id || field.index] = value;
          break;
        }
      }
    }
    
    // Work authorization defaults
    if (label.includes("authorized to work")) {
      mapping[field.id || field.index] = profile.workAuthorization || "Yes";
    }
    
    if (label.includes("require sponsorship") || label.includes("visa sponsorship")) {
      mapping[field.id || field.index] = profile.requiresSponsorship ? "Yes" : "No";
    }
    
    // Agreement checkboxes
    if (field.type === "checkbox" && (label.includes("agree") || label.includes("terms"))) {
      mapping[field.id || field.index] = true;
    }
  }
  
  return mapping;
}

/**
 * Combine AI mapping with fallback
 */
export function mergeMapings(aiMapping, fallbackMapping) {
  return { ...fallbackMapping, ...aiMapping };
}

export default {
  AI_MAPPING_PROMPT,
  buildMappingRequest,
  parseAIResponse,
  fallbackMapping,
  mergeMapings,
};
