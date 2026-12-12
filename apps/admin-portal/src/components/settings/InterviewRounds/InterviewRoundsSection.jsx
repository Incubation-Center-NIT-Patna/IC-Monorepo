"use client";

import CardWrapper from "@/components/Common/CardWrapper";
import SectionTitle from "@/components/Common/SectionTitle";
import { Users, Plus } from '@/components/icons';
import InterviewRoundsList from "./InterviewRoundsList";

export default function InterviewRoundsSection({rounds = [], onAddRound, onDeleteRound, onReactivate }) {
  return (
    <CardWrapper className="p-4">
      <SectionTitle
        title="Interview Rounds"
        action={onAddRound}
        icon={<Users size={16} fill="none" className="stroke-[#1E40AF] dark:stroke-blue-400" />}
        actionIcon={<Plus size={15} />}
        actionText="Add Round"
      />
      <InterviewRoundsList rounds={rounds} onDelete={onDeleteRound} onReactivate={onReactivate}/>
    </CardWrapper>
  );
}
