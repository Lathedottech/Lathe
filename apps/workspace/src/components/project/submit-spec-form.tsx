'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { ROUTES } from '@lathe/shared-contracts';
import { routePath } from '../../lib/engine';
import { postJson } from '../shell/browser-api';
import { Button, TextArea, TextField } from '../ui';
import styles from './project.module.css';

export interface SubmitSpecFormProps {
  readonly projectId: string;
  /** Set to edit: the new text becomes the next version and replaces this specification. */
  readonly supersedes?: {
    readonly id: string;
    readonly version: number;
    readonly title: string;
    readonly body: string;
  };
}

/**
 * Submit a specification, or a new version of one (C4 `submitSpec`). Editing never
 * changes a version in place: the old version is superseded and its approval no
 * longer applies, so a plan made from it needs approving again.
 */
export function SubmitSpecForm({ projectId, supersedes }: SubmitSpecFormProps) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    setDone(false);
    const r = await postJson(routePath(ROUTES.submitSpec.path, { projectId }), {
      title: String(data.get('title') ?? '').trim(),
      body: String(data.get('body') ?? ''),
      ...(supersedes ? { supersedes: supersedes.id } : {}),
    });
    setPending(false);
    if (!r.ok) {
      setError(r.requestId ? `${r.message} (request ${r.requestId})` : r.message);
      return;
    }
    setDone(true);
    if (supersedes) {
      router.push(`/projects/${encodeURIComponent(projectId)}`);
    } else {
      form.current?.reset();
    }
    router.refresh();
  }

  return (
    <form ref={form} className={styles.form} onSubmit={(e) => void submit(e)}>
      <TextField
        name="title"
        label="Title"
        required
        maxLength={200}
        defaultValue={supersedes?.title ?? ''}
      />
      <TextArea
        name="body"
        label="Specification (Markdown)"
        hint="Treated as data. It is shown as plain text and never executed."
        required
        rows={10}
        maxLength={100_000}
        defaultValue={supersedes?.body ?? ''}
      />
      {supersedes && (
        <p className={styles.hint}>
          This submits version {supersedes.version + 1}. Version {supersedes.version} becomes
          superseded and its approval no longer applies.
        </p>
      )}
      <div className={styles.row}>
        <Button type="submit" variant="primary" busy={pending}>
          {supersedes ? 'Submit new version' : 'Submit specification'}
        </Button>
      </div>
      {done && (
        <p role="status" className={styles.ok}>
          Specification submitted.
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
