import type { Metadata } from 'next';
import { Page } from '../../../../components/shell';
import { EmptyState, PageHeader } from '../../../../components/ui';
import { TaskBoard } from '../../../../components/work/task-board';
import { listMembers, orgActions } from '../../../../server/members';
import { load } from '../../../../server/page-data';
import { getProject, getTeam, listTasks } from '../../../../server/work';
import { CreateForm, TaskControls } from '../../../_components/forms';
import ui from '../../../_components/ui.module.css';
import { assigneeNames } from '../../_components/assignees';
import { LoadError } from '../../_components/load-error';

export const metadata: Metadata = { title: 'Project' };

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const [project, tasks, me] = await Promise.all([
    load(getProject, { projectId }),
    load(listTasks, { projectId }),
    load(orgActions.getMe),
  ]);
  if (!project.ok)
    return <LoadError code={project.code === 'validation_failed' ? 'not_found' : project.code} />;
  const p = project.value;
  const perms = me.ok ? me.value.permissions : [];
  // The team crumb needs the team name, which only org-wide readers get without a denial
  // (a project grant alone does not open the team), so guests see no team crumb.
  const [team, members] = await Promise.all([
    perms.includes('teams.read') ? load(getTeam, { teamId: p.teamId }) : Promise.resolve(null),
    perms.includes('members.read') ? load(listMembers) : Promise.resolve(null),
  ]);
  const crumbs = [
    { label: 'Lathe' },
    { label: 'Team Operations', href: '/overview' },
    ...(team?.ok === true ? [{ label: team.value.name, href: `/teams/${p.teamId}` }] : []),
    { label: p.name },
  ];

  return (
    <Page>
      <PageHeader
        crumbs={crumbs}
        title={p.name}
        lede={
          p.can.updateTask
            ? 'Move a task between columns with its state. Every change is checked against your role here.'
            : 'You can read this project. Changing tasks needs a role that works on it.'
        }
      />
      {p.can.createTask && (
        <section className={ui.card} aria-label="New task">
          <CreateForm
            path={`/v1/projects/${encodeURIComponent(p.id)}/tasks`}
            label="Task"
            button="Add task"
            field="title"
          />
        </section>
      )}
      {!tasks.ok ? (
        <LoadError code={tasks.code} />
      ) : tasks.value.items.length === 0 ? (
        <EmptyState
          title="No tasks yet"
          description={
            p.can.createTask
              ? 'Add the first task above. New tasks start in To do.'
              : 'Tasks appear here when someone working on this project adds them.'
          }
        />
      ) : (
        <TaskBoard
          tasks={tasks.value.items}
          assignees={assigneeNames(members)}
          controls={(t) => (
            <TaskControls
              projectId={p.id}
              id={t.id}
              title={t.title}
              status={t.status}
              canUpdate={p.can.updateTask}
              canDelete={p.can.deleteTask}
            />
          )}
        />
      )}
    </Page>
  );
}
