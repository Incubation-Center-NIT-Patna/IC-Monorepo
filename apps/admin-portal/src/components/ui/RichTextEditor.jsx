'use client';

import React, { useState, useRef } from 'react';
import { Eye, Edit2 } from '@/components/icons';
import SafeHtml from './SafeHtml';

export default function RichTextEditor({
  label,
  value = '',
  onChange,
  placeholder = 'Type content here...',
  rows = 4,
  required = false,
  simple = false,
  className = '',
  id,
}) {
  const [activeTab, setActiveTab] = useState('edit'); // 'edit' | 'preview'
  const textareaRef = useRef(null);

  const applyTag = (openTag, closeTag, defaultText = 'text') => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    const currentVal = value || '';
    const selected = currentVal.substring(start, end);

    const replacement = selected
      ? `${openTag}${selected}${closeTag}`
      : `${openTag}${defaultText}${closeTag}`;

    const newVal = currentVal.substring(0, start) + replacement + currentVal.substring(end);
    onChange({ target: { value: newVal } });

    setTimeout(() => {
      el.focus();
      const newCursorPos = start + openTag.length + (selected ? selected.length : defaultText.length);
      el.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const handleInsertLink = () => {
    const raw = prompt('Enter destination URL (e.g., https://example.com):', 'https://');
    if (!raw) return;
    const trimmed = raw.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      alert('Only http:// or https:// URLs are allowed.');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        alert('Only http:// or https:// URLs are allowed.');
        return;
      }
    } catch {
      alert('Please enter a valid URL.');
      return;
    }
    const escapedUrl = trimmed.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    applyTag(`<a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" class="text-[#1E40AF] dark:text-blue-400 underline">`, '</a>', 'link text');
  };

  const handleClearTags = () => {
    if (!value) return;
    const stripped = value.replace(/<[^>]*>?/gm, '');
    onChange({ target: { value: stripped } });
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between">
          <label htmlFor={id} className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {label} {required && <span className="text-rose-500">*</span>}
          </label>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[10px]">
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`px-2 py-0.5 rounded font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                activeTab === 'edit'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Edit2 className="w-3 h-3" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-2 py-0.5 rounded font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
                activeTab === 'preview'
                  ? 'bg-white dark:bg-slate-900 text-[#1E40AF] dark:text-blue-400 shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Preview</span>
            </button>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 dark:border-[#263047] bg-white dark:bg-[#0B0D13] overflow-hidden focus-within:border-[#1E40AF] dark:focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-[#1E40AF]/30 dark:focus-within:ring-blue-500/30 transition-all">
        {/* Formatting Toolbar */}
        {activeTab === 'edit' && (
          <div className="flex flex-wrap items-center gap-1 p-1.5 bg-slate-50 dark:bg-[#07090E] border-b border-slate-200 dark:border-[#1B202C] text-xs">
            <button
              type="button"
              onClick={() => applyTag('<b>', '</b>', 'bold text')}
              className="px-2 py-1 rounded bg-white dark:bg-[#121622] hover:bg-slate-200 dark:hover:bg-[#192033] text-slate-800 dark:text-white font-bold border border-slate-200 dark:border-[#263047] transition-colors shadow-2xs cursor-pointer"
              title="Bold text"
            >
              B
            </button>
            <button
              type="button"
              onClick={() => applyTag('<i>', '</i>', 'italic text')}
              className="px-2 py-1 rounded bg-white dark:bg-[#121622] hover:bg-slate-200 dark:hover:bg-[#192033] text-slate-800 dark:text-white italic font-semibold border border-slate-200 dark:border-[#263047] transition-colors shadow-2xs cursor-pointer"
              title="Italic text"
            >
              I
            </button>
            <button
              type="button"
              onClick={() => applyTag('<u>', '</u>', 'underlined text')}
              className="px-2 py-1 rounded bg-white dark:bg-[#121622] hover:bg-slate-200 dark:hover:bg-[#192033] text-slate-800 dark:text-white underline font-semibold border border-slate-200 dark:border-[#263047] transition-colors shadow-2xs cursor-pointer"
              title="Underline text"
            >
              U
            </button>
            <span className="w-px h-4 bg-slate-300 dark:bg-[#263047] mx-0.5" />
            {!simple && (
              <button
                type="button"
                onClick={() => applyTag('<h4 class="font-bold text-slate-900 dark:text-white mt-2 mb-1">', '</h4>', 'Heading')}
                className="px-2 py-1 rounded bg-white dark:bg-[#121622] hover:bg-slate-200 dark:hover:bg-[#192033] text-slate-800 dark:text-white font-bold border border-slate-200 dark:border-[#263047] transition-colors text-[11px] shadow-2xs cursor-pointer"
                title="Add Heading"
              >
                H4
              </button>
            )}
            <button
              type="button"
              onClick={() => applyTag('<ul class="list-disc pl-4 space-y-1">\n  <li>', '</li>\n</ul>', 'List item')}
              className="px-2 py-1 rounded bg-white dark:bg-[#121622] hover:bg-slate-200 dark:hover:bg-[#192033] text-slate-800 dark:text-white font-semibold border border-slate-200 dark:border-[#263047] transition-colors text-[11px] shadow-2xs cursor-pointer"
              title="Bullet List"
            >
              • List
            </button>
            {!simple && (
              <button
                type="button"
                onClick={() => applyTag('<mark class="bg-amber-100 dark:bg-amber-500/20 px-1 rounded font-semibold text-amber-900 dark:text-amber-200">', '</mark>', 'highlighted text')}
                className="px-2 py-1 rounded bg-white dark:bg-[#121622] hover:bg-slate-200 dark:hover:bg-[#192033] text-amber-800 dark:text-amber-300 font-semibold border border-slate-200 dark:border-[#263047] transition-colors text-[11px] shadow-2xs cursor-pointer"
                title="Highlight text"
              >
                Highlight
              </button>
            )}
            <button
              type="button"
              onClick={handleInsertLink}
              className="px-2 py-1 rounded bg-white dark:bg-[#121622] hover:bg-slate-200 dark:hover:bg-[#192033] text-blue-700 dark:text-blue-400 font-semibold border border-slate-200 dark:border-[#263047] transition-colors text-[11px] shadow-2xs cursor-pointer"
              title="Insert Link"
            >
              Link
            </button>
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={handleClearTags}
                className="px-2 py-1 rounded bg-slate-100 dark:bg-[#121622] hover:bg-rose-50 dark:hover:bg-red-500/15 hover:text-rose-700 dark:hover:text-red-400 text-slate-500 dark:text-slate-300 font-medium text-[10px] border border-slate-200 dark:border-[#263047] transition-colors cursor-pointer"
                title="Remove formatting HTML tags"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Content Area: Editor vs Preview */}
        {activeTab === 'edit' ? (
          <textarea
            ref={textareaRef}
            id={id}
            rows={rows}
            required={required}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            className={`w-full p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 bg-white dark:bg-[#0B0D13] focus:outline-none leading-relaxed resize-y ${simple ? 'font-sans' : 'font-mono'}`}
          />
        ) : (
          <div className="p-3 text-xs text-slate-800 dark:text-white min-h-[100px] max-h-64 overflow-y-auto bg-slate-50 dark:bg-[#07090E] leading-relaxed font-sans border-t border-slate-200 dark:border-[#1B202C]">
            {value ? (
              <SafeHtml
                html={value}
                className="prose prose-xs dark:prose-invert max-w-none text-slate-800 dark:text-slate-200 space-y-1.5"
              />
            ) : (
              <span className="text-slate-400 dark:text-slate-500 italic">No formatted content to preview yet...</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
