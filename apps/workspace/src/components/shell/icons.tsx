/**
 * Outline icons for the Workspace shell and dashboard, drawn inline (Lucide-style paths, ISC License).
 * Stroke uses `currentColor`, so the surrounding text or tile sets the color.
 */
export type WsIconName =
  | 'layout'
  | 'layers'
  | 'folder'
  | 'box'
  | 'bot'
  | 'shield-check'
  | 'plug'
  | 'headset'
  | 'users'
  | 'code'
  | 'package'
  | 'ghost'
  | 'search'
  | 'bell'
  | 'chevron-down'
  | 'plus'
  | 'more'
  | 'x'
  | 'arrow-right'
  | 'trending-up'
  | 'trending-down'
  | 'check'
  | 'menu'
  | 'play'
  | 'file-text'
  | 'settings';

const PATHS: Readonly<Record<WsIconName, readonly string[]>> = {
  layout: ['M3 3h7v9H3z', 'M14 3h7v5h-7z', 'M14 12h7v9h-7z', 'M3 16h7v5H3z'],
  layers: ['M12 2l9 5-9 5-9-5z', 'M3 12l9 5 9-5', 'M3 17l9 5 9-5'],
  folder: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  box: ['M21 8l-9-5-9 5 9 5z', 'M3 8v8l9 5 9-5V8', 'M12 13v8'],
  bot: [
    'M12 4v4',
    'M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
    'M9 14h.01',
    'M15 14h.01',
  ],
  'shield-check': ['M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z', 'M9 12l2 2 4-4'],
  plug: ['M9 2v6', 'M15 2v6', 'M6 8h12v4a6 6 0 0 1-12 0z', 'M12 18v4'],
  headset: ['M3 14v-2a9 9 0 0 1 18 0v2', 'M21 14v3a2 2 0 0 1-2 2h-2', 'M3 14v3a2 2 0 0 0 2 2h2'],
  users: [
    'M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    'M2.5 20a6.5 6.5 0 0 1 13 0',
    'M16 4.6a3.5 3.5 0 0 1 0 6.8',
    'M18 14.2a6.5 6.5 0 0 1 3.5 5.8',
  ],
  code: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
  package: ['M21 8l-9-5-9 5v8l9 5 9-5z', 'M3 8l9 5 9-5', 'M12 13v8', 'M7.5 5.5l9 5'],
  ghost: [
    'M5 21V10a7 7 0 0 1 14 0v11l-2.3-1.8-2.4 1.8-2.3-1.8-2.3 1.8-2.4-1.8z',
    'M9.5 10h.01',
    'M14.5 10h.01',
  ],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M21 21l-4.3-4.3'],
  bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.9 1.9 0 0 0 3.4 0'],
  'chevron-down': ['M6 9l6 6 6-6'],
  plus: ['M12 5v14', 'M5 12h14'],
  more: ['M12 5h.01', 'M12 12h.01', 'M12 19h.01'],
  x: ['M18 6L6 18', 'M6 6l12 12'],
  'arrow-right': ['M5 12h14', 'M13 6l6 6-6 6'],
  'trending-up': ['M3 17l6-6 4 4 8-8', 'M14 7h7v7'],
  'trending-down': ['M3 7l6 6 4-4 8 8', 'M14 17h7v-7'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  play: ['M7 4l13 8-13 8z'],
  'file-text': [
    'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
    'M14 3v5h5',
    'M9 13h6',
    'M9 17h6',
  ],
  settings: [
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    'M12 2v3',
    'M12 19v3',
    'M4.9 4.9l2.1 2.1',
    'M17 17l2.1 2.1',
    'M2 12h3',
    'M19 12h3',
    'M4.9 19.1L7 17',
    'M17 7l2.1-2.1',
  ],
};

export interface WsIconProps {
  readonly name: WsIconName;
  readonly size?: number;
  readonly className?: string | undefined;
}

export function WsIcon({ name, size = 20, className }: WsIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
