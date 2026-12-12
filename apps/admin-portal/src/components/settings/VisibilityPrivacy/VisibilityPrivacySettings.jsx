"use client";

import CardWrapper from "@/components/Common/CardWrapper";
import SectionTitle from "@/components/Common/SectionTitle";
import PrivacySettingItem from "./PrivacySettingItem";
import { Eye } from '@/components/icons';

export default function VisibilityPrivacySettings({ settings = [], onToggle }) {
  return (
    <CardWrapper className="p-4">
      <SectionTitle icon={<Eye size={18} fill="none" className="stroke-[#1E40AF] dark:stroke-blue-400" />} title="Visibility & Privacy" />
      <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800 bg-slate-50 dark:bg-slate-900/60 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
        {settings.map((setting) => (
          <PrivacySettingItem
            key={setting.id}
            setting={setting}
            onToggle={onToggle}
          />
        ))}
      </div>
    </CardWrapper>
  );
}
