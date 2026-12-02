import type { IconName } from '../../app/(marketing)/content';

/**
 * Outline icons for the marketing page, drawn inline so the page loads no image and no icon
 * package. Paths follow the Lucide icon set (ISC License), simplified. Stroke uses
 * `currentColor`, so color comes from the surrounding text and its tokens.
 */
type ExtraIcon = 'arrow-right' | 'check' | 'github' | 'menu' | 'play';

/** Any icon this file can draw. */
export type IconKey = IconName | ExtraIcon;

const PATHS: Readonly<Record<IconName | ExtraIcon, readonly string[]>> = {
  'file-text': [
    'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
    'M14 3v5h5',
    'M9 13h6',
    'M9 17h6',
  ],
  code: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
  'shield-check': ['M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z', 'M9 12l2 2 4-4'],
  package: ['M21 8l-9-5-9 5v8l9 5 9-5z', 'M3 8l9 5 9-5', 'M12 13v8', 'M7.5 5.5l9 5'],
  ghost: [
    'M5 21V10a7 7 0 0 1 14 0v11l-2.3-1.8-2.4 1.8-2.3-1.8-2.3 1.8-2.4-1.8z',
    'M9.5 10h.01',
    'M14.5 10h.01',
  ],
  target: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
    'M12 11.5a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1z',
  ],
  sparkles: [
    'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z',
    'M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z',
  ],
  users: [
    'M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    'M2.5 20a6.5 6.5 0 0 1 13 0',
    'M16 4.6a3.5 3.5 0 0 1 0 6.8',
    'M18 14.2a6.5 6.5 0 0 1 3.5 5.8',
  ],
  briefcase: [
    'M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',
    'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    'M3 13h18',
  ],
  box: ['M21 8l-9-5-9 5 9 5z', 'M3 8v8l9 5 9-5V8', 'M12 13v8'],
  terminal: ['M4 17l6-6-6-6', 'M12 19h8'],
  'arrow-right': ['M5 12h14', 'M13 6l6 6-6 6'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  github: [
    'M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.1-1.3-.3-2.5-1-3.5.3-1.2.3-2.4 0-3.5 0 0-1 0-3 1.5a15 15 0 0 0-8 0C6 2 5 2 5 2c-.3 1.2-.3 2.3 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.4.5-.7 1-.9 1.7-.2.6-.2 1.2-.1 1.8v4',
    'M9 18c-4.5 2-5-2-7-2',
  ],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  play: ['M7 4l13 8-13 8z'],
};

export interface IconProps {
  readonly name: IconName | ExtraIcon;
  readonly size?: number;
  readonly className?: string | undefined;
  /** Set for an icon that carries meaning on its own. Otherwise the icon is hidden from screen readers. */
  readonly label?: string;
}

export function Icon({ name, size = 20, className, label }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label === undefined ? undefined : 'img'}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
      focusable="false"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
