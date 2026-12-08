import React from 'react';
import { ArrowLeft } from './icons';
import { Button } from './primitives';
import TemplateCard from './TemplateCard';
import { getAllTemplates, resolveTemplateId } from '../templates/registry';

/**
 * Full-page Resume Templates gallery (#/templates).
 */
export default function TemplatesPage({
  mode,
  profiles = [],
  activeProfile,
  onUseTemplate,
  onApplyToCurrent,
  onGoResumes,
}) {
  const templates = getAllTemplates();
  const canCreate = mode !== 'guest' || profiles.length < 5;
  const activeTemplateId = activeProfile ? resolveTemplateId(activeProfile.templateId) : null;

  return (
    <main className="jr-dashboard-page" aria-labelledby="templates-title" tabIndex="-1">
      <div className="jr-dashboard-inner">
        <div className="jr-dashboard-heading">
          <div>
            <h1 id="templates-title" tabIndex="-1">Resume templates</h1>
            <p className="jr-templates-page-sub">
              Single-column, ATS-readable LaTeX layouts compiled cleanly to PDF.
            </p>
          </div>
          <div className="jr-dashboard-actions">
            {(mode === 'guest' || mode === 'account') && (
              <Button variant="secondary" size="md" onClick={onGoResumes}>
                <ArrowLeft size={16} />
                <span>Your resumes</span>
              </Button>
            )}
          </div>
        </div>

        <section className="jr-tpl-page-grid" aria-label="Available resume templates">
          {templates.map((tpl) => {
            const isCurrent = Boolean(activeProfile && tpl.id === activeTemplateId);
            return (
              <TemplateCard
                key={tpl.id}
                template={tpl}
                isCurrent={isCurrent}
                actionLabel="Use this template"
                disablePrimary={!canCreate}
                disabledReason={!canCreate ? 'Resume limit reached (5 in guest mode)' : undefined}
                onUse={onUseTemplate}
                secondaryLabel={activeProfile ? `Apply to ${activeProfile.profileName || 'current'}` : undefined}
                secondaryDisabled={isCurrent}
                onSecondary={activeProfile ? onApplyToCurrent : undefined}
              />
            );
          })}
        </section>
      </div>
    </main>
  );
}
