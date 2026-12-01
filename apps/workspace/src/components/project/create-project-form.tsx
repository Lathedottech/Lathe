'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { ROUTES } from '@lathe/shared-contracts';
import { postJson } from '../shell/browser-api';
import { Button, TextField } from '../ui';
import styles from './project.module.css';

const SLUG = '[a-z][a-z0-9\\-]{0,62}';

/** Create a project (C4 `createProject`). The Engine validates again and decides who may. */
export function CreateProjectForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    setPending(true);
    setError(null);
    setCreated(null);
    const r = await postJson(ROUTES.createProject.path, {
      name,
      slug: String(data.get('slug') ?? '').trim(),
      targetApp: String(data.get('targetApp') ?? '').trim(),
    });
    setPending(false);
    if (!r.ok) {
      setError(r.requestId ? `${r.message} (request ${r.requestId})` : r.message);
      return;
    }
    form.current?.reset();
    setCreated(name);
    router.refresh();
  }

  return (
    <form ref={form} className={styles.form} onSubmit={(e) => void submit(e)}>
      <TextField name="name" label="Project name" required maxLength={120} />
      <TextField
        name="slug"
        label="Slug"
        hint="Lowercase letters, digits and hyphens, for example support-desk-kb."
        required
        pattern={SLUG}
        maxLength={63}
      />
      <TextField
        name="targetApp"
        label="Target app"
        hint="The folder under apps/ that Lathe builds into, for example support-desk."
        required
        pattern={SLUG}
        maxLength={63}
      />
      <div className={styles.row}>
        <Button type="submit" variant="primary" busy={pending}>
          Create project
        </Button>
      </div>
      {created !== null && (
        <p role="status" className={styles.ok}>
          Project “{created}” created.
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
