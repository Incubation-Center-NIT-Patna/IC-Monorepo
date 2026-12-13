'use client';

import React from 'react';
import Modal from '@/components/Common/Modal';
import { Button } from '@/components/ui';
import { AlertCircle, Save } from '@/components/icons';

export default function CmsFormModal({
  isOpen,
  title,
  onClose,
  onSubmit,
  submitText = 'Save',
  formError = '',
  maxWidth = 'max-w-lg',
  isSubmitting = false,
  extraActions = null,
  children,
}) {
  return (
    <Modal isOpen={isOpen} title={title} onClose={onClose} maxWidth={maxWidth}>
      <form onSubmit={onSubmit} className="space-y-4">
        {formError && (
          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {children}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-[#1B202C]">
          <div>{extraActions}</div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={Save} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : submitText}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
