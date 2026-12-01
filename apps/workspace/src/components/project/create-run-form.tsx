'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FAULT_LABEL, ROUTES } from '@lathe/shared-contracts';
import { routePath } from '../../lib/engine';
import { postJson } from '../shell/browser-api';
import { Button, Checkbox, Select } from '../ui';
import styles from './project.module.css';

export interface RunnableSpec {
  readonly id: string;
  readonly title: string;
  readonly version: number;
}

export interface CreateRunFormProps {
  readonly projectId: string;
  /** Approved specifications only. The Engine refuses any other. */
  readonly specs: readonly RunnableSpec[];
}

/**
 * Start a factory run from an approved specification (C4 `createRun`).
 * A demo fault is offered only on a demo run. The Engine enforces the same rule and
 * labels the fault "injected by Lathe" everywhere it appears.
 */
export function CreateRunForm({ projectId, specs }: CreateRunFormProps) {
  const router = useRouter();
  const [demo, setDemo] = useState(false);
  const [fault, setFault] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  if (specs.length === 0)
    return (
      <p className={styles.hint}>
        No approved specification yet. A run starts from an approved specification.
      </p>
    );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const specId = String(new FormData(e.currentTarget).get('specId') ?? '');
    setPending(true);
    setError(null);
    setStarted(false);
    const r = await postJson(routePath(ROUTES.createRun.path, { projectId }), {
      specId,
      demo,
      faultInjection: demo && fault ? 'drop-tenant-filter' : null,
    });
    setPending(false);
    if (!r.ok) {
      setError(r.requestId ? `${r.message} (request ${r.requestId})` : r.message);
      return;
    }
    setStarted(true);
    router.refresh();
  }

  return (
    <form className={styles.form} onSubmit={(e) => void submit(e)}>
      <Select name="specId" label="Specification" required defaultValue={specs[0]?.id}>
        {specs.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title} (version {s.version})
          </option>
        ))}
      </Select>
      <Checkbox
        label="Demo run"
        checked={demo}
        onChange={(e) => {
          setDemo(e.target.checked);
          if (!e.target.checked) setFault(false);
        }}
      />
      <Checkbox
        label={`Inject the demo fault “drop-tenant-filter” (${FAULT_LABEL})`}
        checked={fault}
        disabled={!demo}
        onChange={(e) => setFault(e.target.checked)}
      />
      <div className={styles.row}>
        <Button type="submit" variant="primary" busy={pending}>
          Start run
        </Button>
      </div>
      {started && (
        <p role="status" className={styles.ok}>
          Run started.
        </p>
      )}
      {error !== null && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </form>
  );
}
