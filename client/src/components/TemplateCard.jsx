import React from 'react';
import { clsx } from 'clsx';
import { Check } from './icons';
import { Badge, Button } from './primitives';

/**
 * Shared template preview card used in TemplateGalleryModal, TemplatesPage,
 * and the Dashboard's Templates section.
 */
export default function TemplateCard({
  template,
  isCurrent = false,
  actionLabel = 'Use this template',
  currentLabel = 'Current template',
  disablePrimary = false,
  disabledReason,
  onUse,
  secondaryLabel,
  secondaryDisabled = false,
  onSecondary,
  compact = false,
}) {
  return (
    <article
      className={clsx(
        'jr-tpl-card',
        isCurrent && 'is-current',
        compact && 'is-compact'
      )}
    >
      <div className="jr-tpl-thumb-wrap">
        <img
          src={template.thumbnail}
          alt={`${template.name} resume template preview`}
          width={600}
          height={776}
          loading="lazy"
          decoding="async"
          className="jr-tpl-card-img"
        />
      </div>

      <div className="jr-tpl-card-body">
        <div className="jr-tpl-card-head">
          <h3 className="jr-tpl-card-name">{template.name}</h3>
          {isCurrent && <Badge variant="accent">Current</Badge>}
        </div>

        <p className="jr-tpl-card-desc">{template.description}</p>

        {!compact && (
          <div className="jr-tpl-card-tags" aria-label="Template tags">
            {(template.tags || []).slice(0, 3).map((tag) => (
              <Badge key={tag}>{tag}</Badge>
            ))}
          </div>
        )}

        <div className="jr-tpl-card-actions">
          <Button
            variant={disablePrimary && isCurrent ? 'secondary' : 'primary'}
            size="sm"
            disabled={disablePrimary}
            title={disablePrimary ? disabledReason : undefined}
            className="w-full"
            onClick={() => onUse?.(template.id)}
          >
            {disablePrimary && isCurrent ? (
              <>
                <Check size={14} />
                <span>{currentLabel}</span>
              </>
            ) : (
              <span>{actionLabel}</span>
            )}
          </Button>
          {secondaryLabel && onSecondary && (
            <Button
              variant="secondary"
              size="sm"
              disabled={secondaryDisabled}
              className="w-full"
              onClick={() => onSecondary(template.id)}
            >
              {secondaryDisabled ? (
                <>
                  <Check size={14} />
                  <span>{currentLabel}</span>
                </>
              ) : (
                <span>{secondaryLabel}</span>
              )}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
