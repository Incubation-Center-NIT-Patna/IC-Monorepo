"use client";

import Modal from "@/components/Common/Modal";

export default function AddInterviewRoundModal({ isOpen, round, teams = [], onClose, onChange, onSubmit }) {
  return (
    <Modal isOpen={isOpen} title="Add Interview Round" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5 md:col-span-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Team *
            </span>
            <select
              value={round?.teamId ?? ""}
              onChange={(e) => onChange("teamId", e.target.value)}
              required
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 outline-none transition-all focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900"
            >
              <option value="">Select a team...</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 md:col-span-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Round Title *
            </span>

            <input
              value={round?.title ?? ""}
              onChange={(e) => onChange("title", e.target.value)}
              placeholder="Technical Screening"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 outline-none transition-all focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Duration (Minutes) *</span>

            <input
              type="number"
              min={1}
              inputMode="numeric"
              value={round?.duration ?? ""}
              onChange={(e) => onChange("duration", e.target.value)}
              placeholder="30"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 outline-none transition-all focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Interviewer Name *
            </span>

            <input
              value={round?.interviewer ?? ""}
              onChange={(e) => onChange("interviewer", e.target.value)}
              placeholder="Peer Lead / Mentor"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 outline-none transition-all focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900"
            />
          </label>
        </div>

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border cursor-pointer border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          <button
            type="submit"
            className="rounded-lg cursor-pointer bg-[#1E40AF] dark:bg-blue-600 hover:bg-[#1E3A8A] dark:hover:bg-blue-500 px-4 py-2 text-xs font-bold text-white transition shadow-xs"
          >
            Add Round
          </button>
        </div>
      </form>
    </Modal>
  );
}
