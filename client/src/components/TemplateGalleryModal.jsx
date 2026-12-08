import React, { useEffect, useRef } from 'react';
import { X } from './icons';
import { IconButton } from './primitives';
import TemplateCard from './TemplateCard';
import { getAllTemplates, resolveTemplateId } from '../templates/registry';

/**
 * Responsive Template Gallery modal supporting both creating a new resume
 * from a chosen template ('create' mode) and switching templates on an
 * existing resume ('switch' mode).
 */
export default function TemplateGalleryModal({
  isOpen,
  mode = 'create',
  currentTemplateId = 'jake',
  onClose,
  onSelectTemplate,
}) {
  const modalRef = useRef(null);
  const templates = getAllTemplates();
  const activeId = resolveTemplateId(currentTemplateId);
  const isSwitch = mode === 'switch';

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousFocus = document.activeElement;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
        return;
      }
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusable = [
        ...modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        ),
      ].filter((el) => !el.disabled && el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    const rafId = requestAnimationFrame(() => {
      const firstAction = modalRef.current?.querySelector('button:not(:disabled)');
      firstAction?.focus();
    });

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="jr-modal-backdrop"
      role="presentation"
      onClick={() => onClose?.()}
    >
      <div
        ref={modalRef}
        className="jr-modal jr-template-gallery-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-gallery-title"
        aria-describedby="template-gallery-subtitle"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="jr-tpl-modal-header">
          <div className="min-w-0">
            <h2 id="template-gallery-title" className="jr-tpl-modal-title">
              {isSwitch ? 'Change template' : 'Choose a template'}
            </h2>
            <p id="template-gallery-subtitle" className="jr-tpl-modal-subtitle">
              {isSwitch
                ? 'All your resume content, bullets, and section order stay intact.'
                : 'Single-column, ATS-readable LaTeX layouts compiled cleanly to PDF.'}
            </p>
          </div>
          <IconButton
            onClick={() => onClose?.()}
            aria-label="Close template gallery"
            title="Close"
            className="flex-shrink-0"
          >
            <X size={18} />
          </IconButton>
        </header>

        <div className="jr-tpl-modal-body">
          <div className="jr-tpl-grid">
            {templates.map((tpl) => {
              const isCurrent = isSwitch && tpl.id === activeId;
              return (
                <TemplateCard
                  key={tpl.id}
                  template={tpl}
                  isCurrent={isCurrent}
                  disablePrimary={isCurrent}
                  onUse={onSelectTemplate}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
