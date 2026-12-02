'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { WsIcon } from './icons';
import { filterItems } from '../../lib/dashboard-view';
import styles from './shell.module.css';

export interface PaletteItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly group: string;
}

/**
 * The search field of the top bar. Clicking it, or pressing Ctrl K (Cmd K on macOS), opens a
 * command palette: a native modal dialog, so focus is trapped and Escape closes it.
 */
export function CommandPalette({ items }: { readonly items: readonly PaletteItem[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openPalette();
      }
    }
    function openPalette() {
      const dialog = dialogRef.current;
      if (dialog === null || dialog.open) return;
      dialog.showModal();
      inputRef.current?.focus();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function close() {
    dialogRef.current?.close();
  }

  const shown = filterItems(items, query);

  return (
    <>
      <button
        type="button"
        className={styles.search}
        aria-haspopup="dialog"
        aria-label="Search anything. Opens the command palette, shortcut Control K."
        onClick={() => {
          dialogRef.current?.showModal();
          inputRef.current?.focus();
        }}
      >
        <WsIcon name="search" size={18} />
        <span className={styles.searchText}>Search anything…</span>
        <kbd className={styles.kbd}>Ctrl K</kbd>
      </button>

      <dialog
        ref={dialogRef}
        className={styles.palette}
        aria-labelledby="palette-title"
        onClose={() => setQuery('')}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        }}
      >
        <h2 id="palette-title" className={styles.visuallyHidden}>
          Command palette
        </h2>
        <div className={styles.paletteSearch}>
          <WsIcon name="search" size={18} />
          <input
            ref={inputRef}
            type="search"
            className={styles.paletteInput}
            placeholder="Type a command or search…"
            aria-label="Search commands and pages"
            value={query}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
          />
          <button type="button" className={styles.iconButton} aria-label="Close" onClick={close}>
            <WsIcon name="x" size={18} />
          </button>
        </div>
        {shown.length === 0 ? (
          <p className={styles.paletteEmpty}>No match for “{query}”.</p>
        ) : (
          <ul className={styles.paletteList}>
            {shown.map((item) => (
              <li key={item.id}>
                <a href={item.href} className={styles.paletteItem} onClick={close}>
                  <span>{item.label}</span>
                  <span className={styles.paletteGroup}>{item.group}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </dialog>
    </>
  );
}
