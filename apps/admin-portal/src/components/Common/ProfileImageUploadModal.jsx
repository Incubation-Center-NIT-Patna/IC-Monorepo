'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import apiClient from '@/lib/api';
import {
  X,
  Upload,
  UploadCloud,
  Check,
  Trash2,
  Image as ImageIcon,
  RotateCw,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  Loader2,
} from '@/components/icons';

export default function ProfileImageUploadModal({
  isOpen,
  onClose,
  onSave,
  initialImage = '',
  title = 'Upload Profile Photo',
  subtitle = 'Select and adjust your image',
  saveText = 'Save',
}) {
  const [selectedImage, setSelectedImage] = useState(initialImage);
  const [pendingFile, setPendingFile] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
  const objectUrlRef = useRef(null);

  const revokePreviewUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    if (isOpen) {
      revokePreviewUrl();
      Promise.resolve().then(() => {
        if (!active) return;
        setSelectedImage(initialImage);
        setPendingFile(null);
        setZoom(1);
        setRotation(0);
        setError('');
      });
    }
    return () => {
      active = false;
      revokePreviewUrl();
    };
  }, [isOpen, initialImage]);

  if (!isOpen) return null;

  const handleFileSelect = (file) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Image size exceeds 5MB limit');
      return;
    }

    revokePreviewUrl();
    const previewUrl = URL.createObjectURL(file);
    objectUrlRef.current = previewUrl;

    setPendingFile(file);
    setSelectedImage(previewUrl);
    setError('');
    setZoom(1);
    setRotation(0);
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
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const renderTransformedFile = async (file, previewSrc, zoomFactor, rotationDeg) => {
    if (zoomFactor === 1 && rotationDeg === 0) return file;

    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = previewSrc;
    });

    const size = 400;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.translate(size / 2, size / 2);
    ctx.rotate((rotationDeg * Math.PI) / 180);
    ctx.scale(zoomFactor, zoomFactor);

    const coverScale = Math.max(size / img.width, size / img.height);
    const drawW = img.width * coverScale;
    const drawH = img.height * coverScale;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

    const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, outputType, 0.92));
    if (!blob) return file;
    return new File([blob], file.name || 'avatar.jpg', { type: outputType });
  };

  const handleSave = async () => {
    if (!pendingFile) {
      onSave(selectedImage);
      onClose();
      return;
    }

    try {
      setIsUploading(true);
      setError('');

      const fileToUpload = await renderTransformedFile(
        pendingFile,
        selectedImage,
        zoom,
        rotation
      );

      const formData = new FormData();
      formData.append('file', fileToUpload);

      const data = await apiClient.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (data && data.success && data.url) {
        revokePreviewUrl();
        setPendingFile(null);
        onSave(data.url);
        onClose();
      } else {
        throw new Error(data?.message || 'Upload failed');
      }
    } catch (err) {
      setError(err?.message || 'Image upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
        accept="image/*"
        className="hidden"
      />

      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0E131D] border border-slate-200 dark:border-[#28354E] shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] font-sans text-slate-900 dark:text-white animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1B202C] flex items-center justify-between bg-slate-50/70 dark:bg-[#07090E]">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">{title}</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex flex-col items-center justify-center space-y-5">
          {/* Circular Preview Container */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`relative w-44 h-44 rounded-full overflow-hidden border-4 transition-all cursor-pointer flex items-center justify-center group ${
              isDragging
                ? 'border-[#1E40AF] dark:border-blue-500 ring-4 ring-blue-100 dark:ring-blue-500/20'
                : 'border-[#1E40AF] dark:border-blue-500 hover:border-[#1E3A8A] dark:hover:border-blue-400 ring-4 ring-slate-100 dark:ring-slate-800 shadow-lg'
            }`}
          >
            {selectedImage ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedImage}
                  alt="Profile Avatar Preview"
                  className="w-full h-full object-cover transition-transform duration-150"
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  }}
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-xs font-semibold gap-1">
                  <ImageIcon className="w-5 h-5" />
                  <span>Change Photo</span>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center p-4 text-center text-slate-400 dark:text-slate-500 group-hover:text-[#1E40AF] dark:group-hover:text-blue-400">
                <UploadCloud className="w-8 h-8 mb-1 transition-transform group-hover:scale-110" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 group-hover:text-[#1E40AF] dark:group-hover:text-blue-400">
                  Click or drag photo
                </span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">PNG, JPG up to 5MB</span>
              </div>
            )}

            {isUploading && (
              <div className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xs flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-[#1E40AF] dark:text-blue-400 animate-spin" />
              </div>
            )}
          </div>

          {/* Quick Adjustment Controls */}
          {selectedImage && (
            <div className="w-full bg-slate-50 dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Zoom Adjust</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(z - 0.2, 0.8))}
                    className="p-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono text-[11px]">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(z + 0.2, 2.5))}
                    className="p-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#1E40AF] dark:text-blue-400" />
                  <span>Rotate 90°</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {error && <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">{error}</p>}

          {/* Action Buttons */}
          <div className="w-full flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#1E40AF] dark:text-blue-400" />
              <span>{selectedImage ? 'Change File' : 'Browse File'}</span>
            </button>

            <div className="flex items-center gap-2">
              {selectedImage && (
                <button
                  type="button"
                  onClick={() => {
                    revokePreviewUrl();
                    setPendingFile(null);
                    setSelectedImage('');
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                  title="Remove photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedImage || isUploading}
                onClick={handleSave}
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#1E40AF] dark:bg-blue-600 hover:bg-[#1E3A8A] dark:hover:bg-blue-500 text-white font-semibold text-xs shadow-xs transition-colors disabled:opacity-40 cursor-pointer"
              >
                <span>{saveText}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}
