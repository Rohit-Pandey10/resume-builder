export const DEFAULT_TEMPLATE_ID = 'jake';

export const ALLOWED_TEMPLATE_IDS = [
  'jake',
  'classic-serif',
  'modern-sans',
  'compact-dense',
];

const ALLOWED_SET = new Set(ALLOWED_TEMPLATE_IDS);

/**
 * Validates a templateId against the server whitelist and falls back to 'jake'.
 *
 * @param {unknown} templateId
 * @returns {string}
 */
export function sanitizeTemplateId(templateId) {
  if (typeof templateId === 'string') {
    const trimmed = templateId.trim();
    if (ALLOWED_SET.has(trimmed)) {
      return trimmed;
    }
  }
  return DEFAULT_TEMPLATE_ID;
}
