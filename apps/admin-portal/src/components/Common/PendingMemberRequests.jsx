'use client';

import React from 'react';
import { Badge, Button, Card } from '@/components/ui';
import { AlertCircle } from '@/components/icons';

export default function PendingMemberRequests({
  requests = [],
  processingId = null,
  isSuperAdmin = true,
  showTeamBadge = true,
  title = 'Pending Member Requests',
  subtitle,
  onApprove,
  onReject,
}) {
  if (!requests || requests.length === 0) return null;

  const resolvedSubtitle =
    subtitle ||
    (isSuperAdmin
      ? 'Approve or reject user add/delete requests from Team Leads & Co-Leads'
      : 'Awaiting Super Admin approval');

  return (
    <Card
      padding="p-0"
      className="overflow-hidden border border-slate-200 dark:border-[#1B202C] rounded-lg"
    >
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1B202C] flex items-center justify-between bg-slate-50/80 dark:bg-[#07090E]">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-500" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
            {title} ({requests.length})
          </h3>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {resolvedSubtitle}
        </span>
      </div>
      <div className="divide-y divide-slate-200 dark:divide-[#1B202C]">
        {requests.map((req) => {
          const isDelete = req.type === 'DELETE_MEMBER' || req.type === 'REMOVE_MEMBER';
          const isCreateNew = req.type === 'ADD_NEW' || req.type === 'CREATE_AND_ADD_MEMBER';
          const targetLabel =
            req.targetUser?.name ||
            req.targetUser?.email ||
            req.payload?.name ||
            req.payload?.email ||
            'Member';
          const targetEmail = req.targetUser?.email || req.payload?.email;
          const positionLabel = req.payload?.position;
          const busy = processingId === req.id;

          return (
            <div
              key={req.id}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0B0D13]"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={isDelete ? 'red' : 'emerald'} size="xs">
                    {isDelete
                      ? 'Delete Member'
                      : isCreateNew
                        ? 'New User + Add'
                        : 'Add Member'}
                  </Badge>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {targetLabel}
                  </span>
                  {targetEmail && targetEmail !== targetLabel && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      ({targetEmail})
                    </span>
                  )}
                  {showTeamBadge && (
                    <Badge variant="blue" size="xs">
                      {req.team?.name || 'Team'}
                    </Badge>
                  )}
                  {positionLabel && !isDelete && (
                    <Badge variant="slate" size="xs">
                      {positionLabel}
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Requested by {req.requestedBy?.name || req.requestedBy?.email || 'Team Lead'}
                </p>
              </div>

              {isSuperAdmin ? (
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => onApprove?.(req.id)}
                  >
                    {busy ? 'Processing...' : 'Approve'}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onClick={() => onReject?.(req.id)}
                  >
                    Reject
                  </Button>
                </div>
              ) : (
                <Badge variant="amber" size="xs">
                  Pending Super Admin
                </Badge>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
