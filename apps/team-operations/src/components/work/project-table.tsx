import Link from 'next/link';
import type { ReactNode } from 'react';
import type { OverviewProject } from '../../server/work';
import { Table, type Column } from '../ui';

export interface ProjectRow extends OverviewProject {
  readonly teamName: string;
}

/** Projects with their task counts per state. No progress bar: there is no progress model. */
export function ProjectTable({
  caption,
  projects,
  showTeam,
  empty,
}: {
  readonly caption: string;
  readonly projects: readonly ProjectRow[];
  readonly showTeam: boolean;
  readonly empty: ReactNode;
}) {
  const count = (pick: 'todo' | 'doing' | 'done') => (p: ProjectRow) =>
    p.tasks === null ? '–' : p.tasks[pick];
  const columns: Column<ProjectRow>[] = [
    {
      key: 'name',
      header: 'Project',
      cell: (p) => <Link href={`/projects/${p.id}`}>{p.name}</Link>,
    },
  ];
  if (showTeam) columns.push({ key: 'team', header: 'Team', cell: (p) => p.teamName });
  columns.push(
    { key: 'todo', header: 'To do', align: 'end', cell: count('todo') },
    { key: 'doing', header: 'In progress', align: 'end', cell: count('doing') },
    { key: 'done', header: 'Done', align: 'end', cell: count('done') },
  );
  return (
    <Table caption={caption} columns={columns} rows={projects} rowKey={(p) => p.id} empty={empty} />
  );
}
