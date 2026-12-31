import { formatDate, isGroupUsable } from '@pulikkal/shared';
import { type Dispatch, type SetStateAction, useState } from 'react';
import { Checkbox } from '../../../components/ui/Checkbox';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabs } from '../../../components/ui/Tabs';
import { useGroups } from '../../groups/api';
import { useSafetyCandidates } from '../api';

type SetIds = Dispatch<SetStateAction<Set<number>>>;

function setTicked(setIds: SetIds, id: number, ticked: boolean) {
  setIds((prev) => {
    const next = new Set(prev);
    if (ticked) next.add(id);
    else next.delete(id);
    return next;
  });
}

export interface InviteePickerProps {
  slug: string;
  selectedGroups: Set<number>;
  setSelectedGroups: SetIds;
  selectedStudents: Set<number>;
  setSelectedStudents: SetIds;
}

/**
 * The invitee picker of SCR-SAFETY (docs/09), shared by the create dialog and "Add students".
 * D-143: the groups ticked here are the groups the class tells on WhatsApp; a picked student gets
 * no message.
 */
export function InviteePicker({
  slug,
  selectedGroups,
  setSelectedGroups,
  selectedStudents,
  setSelectedStudents,
}: InviteePickerProps) {
  const [tab, setTab] = useState('groups');
  const [search, setSearch] = useState('');
  const groups = useGroups(slug, false).data?.items ?? [];
  const q = search.trim();
  const candidatesQuery = useSafetyCandidates(slug, q ? { q } : {});
  const candidates = candidatesQuery.data?.items ?? [];

  return (
    <Tabs
      value={tab}
      onValueChange={setTab}
      items={[
        {
          value: 'groups',
          label: 'By group',
          content: (
            <div className="space-y-2">
              <div className="max-h-[200px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
                {groups.length === 0 ? (
                  <p className="p-2 text-[13px] text-text-muted">No groups available.</p>
                ) : (
                  groups.map((g) => (
                    <div
                      key={g.id}
                      className="flex min-h-[44px] items-center justify-between gap-2 px-2"
                    >
                      <Checkbox
                        label={g.name}
                        checked={selectedGroups.has(g.id)}
                        onCheckedChange={(ticked) => setTicked(setSelectedGroups, g.id, ticked)}
                      />
                      <span className="flex flex-wrap items-center justify-end gap-x-2 text-[12px]">
                        {!isGroupUsable(g.wa_status) && (
                          <span className="whitespace-nowrap font-medium text-warning-text">
                            No WhatsApp link
                          </span>
                        )}
                        <span className="tabular whitespace-nowrap text-text-muted">
                          {g.member_count} {g.member_count === 1 ? 'member' : 'members'}
                        </span>
                      </span>
                    </div>
                  ))
                )}
              </div>
              <p className="text-[12px] text-text-muted">
                The WhatsApp messages go to the groups ticked here.
              </p>
            </div>
          ),
        },
        {
          value: 'students',
          label: 'Pick students',
          content: (
            <div className="space-y-2">
              <Input
                label="Search students"
                placeholder="Name, code or phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="max-h-[200px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
                {candidatesQuery.isLoading ? (
                  <Skeleton shape="text" />
                ) : candidates.length === 0 ? (
                  <p className="p-2 text-[13px] text-text-muted">No students found.</p>
                ) : (
                  candidates.map((c) => (
                    <div
                      key={c.id}
                      className="flex min-h-[44px] items-center justify-between gap-2 px-2"
                    >
                      <Checkbox
                        label={`${c.name} (${c.code})`}
                        checked={selectedStudents.has(c.id)}
                        onCheckedChange={(ticked) => setTicked(setSelectedStudents, c.id, ticked)}
                      />
                      {c.attended_on && (
                        <span className="shrink-0 text-[12px] font-medium text-success-text">
                          Attended {formatDate(c.attended_on)}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
              <p className="text-[12px] text-text-muted">
                Picked students are on the attendance list. They get no WhatsApp message.
              </p>
            </div>
          ),
        },
      ]}
    />
  );
}
