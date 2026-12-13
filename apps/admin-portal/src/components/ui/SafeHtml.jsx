'use client';

import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';

const SAFE_HTML_CONFIG = {
  ALLOWED_TAGS: ['b', 'i', 'u', 'a', 'ul', 'ol', 'li', 'p', 'br', 'h4', 'mark', 'strong', 'em'],
  ALLOWED_ATTR: ['href', 'target', 'rel', 'class'],
  ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
};

export default function SafeHtml({ html, className = '', as: Component = 'div', ...props }) {
  const sanitizedHtml = useMemo(() => {
    if (!html || typeof window === 'undefined') return '';
    return DOMPurify.sanitize(html, SAFE_HTML_CONFIG);
  }, [html]);

  return (
    <Component
      className={className}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      {...props}
    />
  );
}
