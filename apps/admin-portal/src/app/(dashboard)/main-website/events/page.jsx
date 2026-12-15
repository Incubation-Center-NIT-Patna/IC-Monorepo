'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import ImageUploader from '@/components/Common/ImageUploader';
import PageHeader from '@/components/Common/PageHeader';
import Toast from '@/components/Common/Toast';
import Modal from '@/components/Common/Modal';
import CmsFormModal from '@/components/Common/CmsFormModal';
import { Button, Input, Select, RichTextEditor, SafeHtml, Badge, ConfirmModal } from '@/components/ui';
import {
  CalendarDays,
  Plus,
  Edit2,
  Trash2,
  MapPin,
  Clock,
  ExternalLink,
  X,
  Users,
  CheckCircle2,
} from '@/components/icons';
import { useCmsSection } from '@/hooks/useCmsSection';

const EMPTY_FORM = {
  title: '',
  tagline: '',
  category: 'Flagship Event',
  date: new Date().toISOString().split('T')[0],
  startDate: '',
  endDate: '',
  time: '10:00 AM - 5:00 PM',
  venue: 'Main Auditorium, NIT Patna',
  mode: 'In-Person',
  status: 'Upcoming',
  description: '',
  eligibility: '',
  image: '',
  registrationLink: '#',
  highlights: [],
  speakers: [],
  sponsors: [],
};

export default function EventsManagementPage() {
  const { isSuperAdmin } = useAuth();
  const {
    items: events,
    categories,
    toast,
    setToast,
    deleteId,
    setDeleteId,
    saveItem,
    confirmDelete,
    addCategory,
  } = useCmsSection('events', { hasCategories: true, label: 'Event' });
  const [newCatInput, setNewCatInput] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [highlightDraft, setHighlightDraft] = useState('');
  const [speakerDraft, setSpeakerDraft] = useState({ name: '', role: '' });
  const [sponsorDraft, setSponsorDraft] = useState({
    name: '',
    tier: 'Partner',
    website: '',
    logoUrl: '',
  });

  const handleAddCategory = async () => {
    const val = await addCategory(newCatInput);
    if (val) {
      setFormData((prev) => ({ ...prev, category: val }));
      setNewCatInput('');
      setShowAddCat(false);
    }
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormError('');
    setHighlightDraft('');
    setSpeakerDraft({ name: '', role: '' });
    setSponsorDraft({ name: '', tier: 'Partner', website: '', logoUrl: '' });
    setFormData({
      ...EMPTY_FORM,
      category: categories[0] || 'Flagship Event',
      date: new Date().toISOString().split('T')[0],
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormError('');
    setHighlightDraft('');
    setSpeakerDraft({ name: '', role: '' });
    setSponsorDraft({ name: '', tier: 'Partner', website: '', logoUrl: '' });
    setFormData({
      title: item.title || '',
      tagline: item.tagline || '',
      category: item.category || categories[0] || 'Flagship Event',
      date: item.date || new Date().toISOString().split('T')[0],
      startDate: item.startDate || '',
      endDate: item.endDate || '',
      time: item.time || '',
      venue: item.venue || '',
      mode: item.mode || 'In-Person',
      status: item.status || 'Upcoming',
      description: item.description || '',
      eligibility: item.eligibility || '',
      image: item.image || '',
      registrationLink: item.registrationLink || '#',
      highlights: Array.isArray(item.highlights) ? item.highlights : [],
      speakers: Array.isArray(item.speakers) ? item.speakers : [],
      sponsors: Array.isArray(item.sponsors) ? item.sponsors : [],
    });
    setIsModalOpen(true);
  };

  const addHighlight = () => {
    const val = highlightDraft.trim();
    if (!val) return;
    setFormData((prev) => ({ ...prev, highlights: [...prev.highlights, val] }));
    setHighlightDraft('');
  };

  const removeHighlight = (idx) => {
    setFormData((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== idx),
    }));
  };

  const addSpeaker = () => {
    if (!speakerDraft.name.trim()) return;
    setFormData((prev) => ({
      ...prev,
      speakers: [
        ...prev.speakers,
        { name: speakerDraft.name.trim(), role: speakerDraft.role.trim() },
      ],
    }));
    setSpeakerDraft({ name: '', role: '' });
  };

  const removeSpeaker = (idx) => {
    setFormData((prev) => ({
      ...prev,
      speakers: prev.speakers.filter((_, i) => i !== idx),
    }));
  };

  const addSponsor = () => {
    if (!sponsorDraft.name.trim()) return;
    setFormData((prev) => ({
      ...prev,
      sponsors: [
        ...prev.sponsors,
        {
          name: sponsorDraft.name.trim(),
          tier: sponsorDraft.tier.trim() || 'Partner',
          website: sponsorDraft.website.trim() || '',
          logoUrl: sponsorDraft.logoUrl.trim() || '',
        },
      ],
    }));
    setSponsorDraft({ name: '', tier: 'Partner', website: '', logoUrl: '' });
  };

  const removeSponsor = (idx) => {
    setFormData((prev) => ({
      ...prev,
      sponsors: prev.sponsors.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return;
    setFormError('');

    const rawLink = (formData.registrationLink || '').trim();
    const normalizedLink = !rawLink
      ? '#'
      : /^(https?:\/\/|\/|#)/i.test(rawLink)
        ? rawLink
        : `https://${rawLink}`;

    const payload = {
      ...formData,
      registrationLink: normalizedLink,
      tagline: formData.tagline.trim() || null,
      startDate: formData.startDate.trim() || null,
      endDate: formData.endDate.trim() || null,
      eligibility: formData.eligibility.trim() || null,
    };

    setIsSubmitting(true);
    try {
      await saveItem(editingItem?.id, payload);
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.message || 'Failed to save event.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_EVENTS}>
      <div className="space-y-5 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />
        <PageHeader
          icon={CalendarDays}
          title="Manage Events"
          description="Organize event schedules, venues, speakers, and highlights."
          actionText="Add Event"
          actionIcon={Plus}
          onAction={handleOpenAdd}
        />

        <DataTable
          data={events}
          onRowClick={(ev) => setSelectedEvent(ev)}
          columns={[
            {
              key: 'title',
              header: 'Event',
              sortable: true,
              render: (ev) => (
                <div className="flex items-center gap-3">
                  {ev.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={ev.image}
                      alt={ev.title}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src =
                          'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?w=200&auto=format&fit=crop&q=80';
                      }}
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-[#1B202C] shrink-0 shadow-2xs"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-500/18 text-[#1E40AF] dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-100 dark:border-blue-500/35">
                      <CalendarDays className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate max-w-[260px]">
                      {ev.title}
                    </p>
                    {ev.tagline && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-300 font-normal truncate max-w-[260px]">
                        {ev.tagline}
                      </p>
                    )}
                    <span className="text-[10px] text-[#1E40AF] dark:text-blue-400 font-semibold">
                      {ev.category}
                    </span>
                  </div>
                </div>
              ),
            },
            {
              key: 'date',
              header: 'Schedule & Venue',
              sortable: true,
              render: (ev) => (
                <div className="flex flex-col gap-0.5 text-[11px]">
                  <span className="font-semibold text-slate-800 dark:text-white">{ev.date}</span>
                  {ev.time && (
                    <span className="text-slate-500 dark:text-slate-300 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {ev.time}
                    </span>
                  )}
                  {ev.venue && (
                    <span className="text-slate-500 dark:text-slate-300 flex items-center gap-1 truncate max-w-[200px]">
                      <MapPin className="w-3 h-3 shrink-0" /> {ev.venue}
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: 'mode',
              header: 'Details',
              sortable: false,
              render: (ev) => (
                <div className="flex flex-wrap gap-1">
                  <Badge variant="slate" size="xs">
                    {ev.mode || 'In-Person'}
                  </Badge>
                  {Array.isArray(ev.speakers) && ev.speakers.length > 0 && (
                    <Badge variant="blue" size="xs">
                      {ev.speakers.length} Speakers
                    </Badge>
                  )}
                  {Array.isArray(ev.highlights) && ev.highlights.length > 0 && (
                    <Badge variant="purple" size="xs">
                      {ev.highlights.length} Highlights
                    </Badge>
                  )}
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              sortable: true,
              render: (ev) => (
                <Badge
                  variant={
                    ev.status === 'Upcoming'
                      ? 'emerald'
                      : ev.status === 'Live Today' || ev.status === 'Ongoing'
                      ? 'amber'
                      : 'slate'
                  }
                  showDot
                >
                  {ev.status}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              className: 'text-right',
              render: (ev) => (
                <div className="inline-flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Edit2}
                    onClick={() => handleOpenEdit(ev)}
                    title="Edit"
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Trash2}
                    className="hover:bg-rose-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-red-400"
                    onClick={() => setDeleteId(ev.id)}
                    title="Delete"
                  />
                </div>
              ),
            },
          ]}
          searchPlaceholder="Search by title, tagline, or category..."
          searchKeys={['title', 'tagline', 'category', 'venue', 'status']}
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50]}
          emptyMessage="No events found matching your criteria."
        />

        {/* Delete Confirmation */}
        <ConfirmModal
          isOpen={Boolean(deleteId)}
          onClose={() => setDeleteId(null)}
          onConfirm={confirmDelete}
          title="Delete Event"
          message="Are you sure you want to delete this event? It will be removed from the main website."
        />

        {/* View Full Event Details Modal */}
        <Modal
          isOpen={!!selectedEvent}
          onClose={() => setSelectedEvent(null)}
          title={selectedEvent?.title || 'Event Details'}
          maxWidth="max-w-3xl"
        >
          {selectedEvent && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="blue">{selectedEvent.category}</Badge>
                <Badge variant="slate">{selectedEvent.mode || 'In-Person'}</Badge>
                <Badge
                  variant={
                    selectedEvent.status === 'Upcoming'
                      ? 'emerald'
                      : selectedEvent.status === 'Live Today' ||
                        selectedEvent.status === 'Ongoing'
                      ? 'amber'
                      : 'slate'
                  }
                  showDot
                >
                  {selectedEvent.status}
                </Badge>
              </div>

              {selectedEvent.image && (
                <div className="w-full h-48 rounded-md overflow-hidden border border-slate-200 dark:border-slate-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedEvent.image}
                    alt={selectedEvent.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {selectedEvent.tagline && (
                <p className="text-xs font-medium text-[#1E40AF] dark:text-blue-400">
                  {selectedEvent.tagline}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CalendarDays className="w-4 h-4 text-[#1E40AF] dark:text-blue-400 shrink-0" />
                  <span>
                    <strong>Date:</strong> {selectedEvent.date}
                    {selectedEvent.startDate && ` (${selectedEvent.startDate}${selectedEvent.endDate ? ` to ${selectedEvent.endDate}` : ''})`}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Clock className="w-4 h-4 text-[#1E40AF] dark:text-blue-400 shrink-0" />
                  <span>
                    <strong>Timing:</strong> {selectedEvent.time || 'TBD'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 sm:col-span-2">
                  <MapPin className="w-4 h-4 text-[#1E40AF] dark:text-blue-400 shrink-0" />
                  <span>
                    <strong>Venue:</strong> {selectedEvent.venue || 'NIT Patna'}
                  </span>
                </div>
                {selectedEvent.registrationLink && selectedEvent.registrationLink !== '#' && (
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 sm:col-span-2">
                    <ExternalLink className="w-4 h-4 text-[#1E40AF] dark:text-blue-400 shrink-0" />
                    <a
                      href={selectedEvent.registrationLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1E40AF] dark:text-blue-400 font-semibold hover:underline truncate"
                    >
                      {selectedEvent.registrationLink}
                    </a>
                  </div>
                )}
              </div>

              {selectedEvent.description && (
                <SafeHtml
                  html={selectedEvent.description}
                  className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed prose prose-xs dark:prose-invert max-w-none bg-slate-50/70 dark:bg-slate-900/60 p-3 rounded border border-slate-100 dark:border-slate-800"
                />
              )}

              {Array.isArray(selectedEvent.highlights) && selectedEvent.highlights.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Key Highlights
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {selectedEvent.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(selectedEvent.speakers) && selectedEvent.speakers.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Speakers &amp; Mentors
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedEvent.speakers.map((sp, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs"
                      >
                        <p className="font-bold text-slate-900 dark:text-white">{sp.name}</p>
                        {sp.role && <p className="text-[11px] text-slate-500 dark:text-slate-400">{sp.role}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(selectedEvent.sponsors) && selectedEvent.sponsors.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Sponsors &amp; Partners
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedEvent.sponsors.map((sp, i) => (
                      <Badge key={i} variant="blue" size="xs">
                        {sp.name} {sp.tier ? `(${sp.tier})` : ''}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {selectedEvent.eligibility && (
                <div className="p-3 rounded-md bg-blue-50/70 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/30 text-xs text-slate-700 dark:text-slate-300">
                  <strong className="text-[#1E40AF] dark:text-blue-400">Eligibility &amp; Guidelines:</strong>{' '}
                  {selectedEvent.eligibility}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B202C]">
                <Button
                  variant="outline"
                  onClick={() => {
                    const ev = selectedEvent;
                    setSelectedEvent(null);
                    handleOpenEdit(ev);
                  }}
                >
                  Edit
                </Button>
                <Button variant="primary" onClick={() => setSelectedEvent(null)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Create / Edit Event Modal */}
        <CmsFormModal
          isOpen={isModalOpen}
          title={editingItem ? 'Edit Event' : 'Create New Event'}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleSave}
          submitText="Save"
          formError={formError}
          maxWidth="max-w-4xl"
          isSubmitting={isSubmitting}
          extraActions={
            editingItem ? (
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  const idToDelete = editingItem.id;
                  setIsModalOpen(false);
                  setDeleteId(idToDelete);
                }}
              >
                Remove
              </Button>
            ) : null
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Event Title"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Pitchtember 2026"
                  />
                  <Input
                    label="Tagline / Subtitle"
                    value={formData.tagline}
                    onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                    placeholder="e.g. Where Fiction Gets Funded"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1 text-xs">
                      <label className="block text-slate-700 dark:text-slate-300 font-semibold">Category</label>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => setShowAddCat((p) => !p)}
                          className="text-[10px] text-[#1E40AF] dark:text-blue-400 hover:underline font-semibold"
                        >
                          + Add
                        </button>
                      )}
                    </div>
                    {showAddCat ? (
                      <div className="flex items-center gap-1">
                        <Input
                          value={newCatInput}
                          onChange={(e) => setNewCatInput(e.target.value)}
                          placeholder="New..."
                        />
                        <Button size="xs" onClick={handleAddCategory}>
                          Save
                        </Button>
                      </div>
                    ) : (
                      <Select
                        value={formData.category}
                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                        options={categories}
                      />
                    )}
                  </div>

                  <Select
                    label="Status"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    options={['Upcoming', 'Live Today', 'Ongoing', 'Completed', 'Past']}
                  />

                  <Select
                    label="Mode"
                    value={formData.mode}
                    onChange={(e) => setFormData({ ...formData, mode: e.target.value })}
                    options={['In-Person', 'Online', 'Hybrid']}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Display Date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    placeholder="e.g. 2026-09-19 or Nov 2026"
                  />
                  <Input
                    label="Start Date"
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  />
                  <Input
                    label="End Date"
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Timing"
                    value={formData.time}
                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                    placeholder="e.g. 10:00 AM - 5:00 PM"
                  />
                  <Input
                    label="Venue / Location"
                    value={formData.venue}
                    onChange={(e) => setFormData({ ...formData, venue: e.target.value })}
                    placeholder="e.g. CV Raman Hall"
                  />
                  <Input
                    label="Registration / Archive Link"
                    value={formData.registrationLink}
                    onChange={(e) =>
                      setFormData({ ...formData, registrationLink: e.target.value })
                    }
                    placeholder="https://... or #"
                  />
                </div>

                <ImageUploader
                  label="Event Poster / Banner Image"
                  value={formData.image}
                  onChange={(url) => setFormData({ ...formData, image: url })}
                  placeholder="Upload poster or paste URL"
                />

                <RichTextEditor
                  simple
                  label="Description"
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Write event description..."
                />

                <Input
                  label="Eligibility & Guidelines"
                  value={formData.eligibility}
                  onChange={(e) => setFormData({ ...formData, eligibility: e.target.value })}
                  placeholder="e.g. All NIT Patna students, startups, and mentors..."
                />

                {/* Key Highlights */}
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-[#1B202C] space-y-2.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Key Highlights ({formData.highlights.length})
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={highlightDraft}
                      onChange={(e) => setHighlightDraft(e.target.value)}
                      placeholder="Add highlight point..."
                    />
                    <Button type="button" size="sm" onClick={addHighlight} icon={Plus}>
                      Add
                    </Button>
                  </div>
                  {formData.highlights.length > 0 && (
                    <div className="space-y-1">
                      {formData.highlights.map((h, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 bg-white dark:bg-[#111827] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200"
                        >
                          <span className="truncate">{h}</span>
                          <button
                            type="button"
                            onClick={() => removeHighlight(idx)}
                            className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Speakers & Mentors */}
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-[#1B202C] space-y-2.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Speakers &amp; Mentors ({formData.speakers.length})
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    <div className="sm:col-span-2">
                      <Input
                        value={speakerDraft.name}
                        onChange={(e) =>
                          setSpeakerDraft({ ...speakerDraft, name: e.target.value })
                        }
                        placeholder="Speaker Name"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        value={speakerDraft.role}
                        onChange={(e) =>
                          setSpeakerDraft({ ...speakerDraft, role: e.target.value })
                        }
                        placeholder="Role / Designation"
                      />
                    </div>
                    <Button type="button" size="sm" onClick={addSpeaker} icon={Plus}>
                      Add
                    </Button>
                  </div>
                  {formData.speakers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {formData.speakers.map((sp, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 bg-white dark:bg-[#111827] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200"
                        >
                          <strong>{sp.name}</strong>
                          {sp.role && <span className="text-slate-500 dark:text-slate-400">({sp.role})</span>}
                          <button
                            type="button"
                            onClick={() => removeSpeaker(idx)}
                            className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sponsors & Partners */}
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Sponsors &amp; Partners ({formData.sponsors.length})
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <Input
                      value={sponsorDraft.name}
                      onChange={(e) =>
                        setSponsorDraft({ ...sponsorDraft, name: e.target.value })
                      }
                      placeholder="Sponsor Name"
                    />
                    <Input
                      value={sponsorDraft.tier}
                      onChange={(e) =>
                        setSponsorDraft({ ...sponsorDraft, tier: e.target.value })
                      }
                      placeholder="Tier (e.g. Title)"
                    />
                    <Input
                      value={sponsorDraft.website}
                      onChange={(e) =>
                        setSponsorDraft({ ...sponsorDraft, website: e.target.value })
                      }
                      placeholder="Website URL"
                    />
                    <Button type="button" size="sm" onClick={addSponsor} icon={Plus}>
                      Add
                    </Button>
                  </div>
                  {formData.sponsors.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {formData.sponsors.map((sp, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 bg-white dark:bg-[#111827] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200"
                        >
                          <strong>{sp.name}</strong>
                          {sp.tier && <span className="text-slate-500 dark:text-slate-400">({sp.tier})</span>}
                          <button
                            type="button"
                            onClick={() => removeSponsor(idx)}
                            className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

        </CmsFormModal>
      </div>
    </ProtectedRoute>
  );
}
