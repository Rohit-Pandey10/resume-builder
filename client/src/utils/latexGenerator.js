import { escapeLatex, formatHref } from '../templates/shared.js';
import { getTemplate } from '../templates/registry.js';

export { escapeLatex, formatHref };

/**
 * Generates an ATS-compliant .tex document from a profile object.
 *
 * @param {object} profile - ResumeProfile document
 * @returns {string} - Complete valid LaTeX source code
 */
export function generateLatex(profile) {
  if (!profile) return '% No profile data provided';
  return getTemplate(profile?.templateId).generate(profile);
}
