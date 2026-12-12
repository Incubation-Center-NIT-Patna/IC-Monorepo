'use client';

import React, { useState } from 'react';
import { UploadCloud, X, CheckCircle2, Image as ImageIcon, Eye } from '@/components/icons';
import ProfileImageUploadModal from './ProfileImageUploadModal';
import PhotoViewerModal from './PhotoViewerModal';

export default function ImageUploader({
  value = '',
  onChange,
  label = 'Image / Photo',
  placeholder = 'https://... or click upload modal',
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const handleModalSave = (url) => {
    onChange(url);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setIsModalOpen(true);
    }
  };

  return (
    <div className="space-y-1.5 text-xs font-sans">
      {label && (
        <div className="flex items-center justify-between">
          <label className="block text-slate-700 dark:text-slate-300 font-bold">{label}</label>
          {value && (
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>Photo Attached</span>
            </span>
          )}
        </div>
      )}

      {/* Main Upload Box & Trigger Controls */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="flex-1 px-3 py-2 rounded-lg bg-slate-50/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 transition-all font-mono text-[11px]"
          />

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E40AF] dark:bg-blue-600 hover:bg-[#1E3A8A] dark:hover:bg-blue-500 text-white font-semibold text-xs transition-all cursor-pointer shrink-0 shadow-xs active:scale-95"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Upload Photo</span>
          </button>
        </div>

        {/* Live Preview Box or Drag & Drop Trigger Zone */}
        {value ? (
          <div className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div
                onClick={() => setIsViewerOpen(true)}
                title="View full screen"
                className="relative w-11 h-11 rounded-full overflow-hidden bg-white dark:bg-slate-800 border-2 border-[#1E40AF] dark:border-blue-500 shrink-0 cursor-pointer shadow-xs"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={value}
                  alt="Uploaded Image Preview"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </div>

              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {value.startsWith('data:') ? 'Uploaded Image' : value.split('/').pop() || 'Image attached'}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  Click photo to view full screen, or Edit to crop/replace
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pr-1">
              <button
                type="button"
                onClick={() => setIsViewerOpen(true)}
                className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-slate-600 dark:text-slate-300 hover:text-[#1E40AF] dark:hover:text-blue-400 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shadow-2xs"
                title="View full screen"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer shadow-2xs"
              >
                Edit / Crop
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                title="Remove photo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => setIsModalOpen(true)}
            className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed transition-all cursor-pointer ${
              isDragging
                ? 'border-[#1E40AF] dark:border-blue-500 bg-blue-50/50 dark:bg-blue-500/10'
                : 'border-slate-200 dark:border-slate-800 hover:border-[#1E40AF] dark:hover:border-blue-500 bg-slate-50/60 dark:bg-slate-900/50 hover:bg-blue-50/30 dark:hover:bg-blue-500/5'
            }`}
          >
            <div className="p-2 rounded-full bg-white dark:bg-slate-800 text-[#1E40AF] dark:text-blue-400 mb-1.5 border border-slate-200 dark:border-slate-700 shadow-xs">
              <UploadCloud className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Click to upload an image
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Select or drag & drop an image to upload and adjust
            </p>
          </div>
        )}
      </div>

      <ProfileImageUploadModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleModalSave}
        initialImage={value}
        title="Upload Image"
        subtitle="Select, crop, and upload an image"
        saveText="Save"
      />

      <PhotoViewerModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        photos={value ? [{ url: value, title: label }] : []}
        initialIndex={0}
      />
    </div>
  );
}
