import type { PlatformIcon, StepIcon } from './content';

/** Line icons for the landing page. Decorative: the text next to each one names it. */
const common = {
  width: 28,
  height: 28,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const;

export type IconName = StepIcon | PlatformIcon | 'support-desk' | 'operations' | 'ghost' | 'arrow';

export function Icon({ name }: { name: IconName }) {
  switch (name) {
    case 'specify':
      return (
        <svg {...common}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5M9 13h6M9 17h6" />
        </svg>
      );
    case 'build':
      return (
        <svg {...common}>
          <path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14" />
        </svg>
      );
    case 'verify':
      return (
        <svg {...common}>
          <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.500 7-10V6z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case 'deliver':
      return (
        <svg {...common}>
          <path d="m12 3 8 4.500v9L12 21l-8-4.500v-9z" />
          <path d="M4 7.500 12 12l8-4.500M12 12v9" />
        </svg>
      );
    case 'foundation':
      return (
        <svg {...common}>
          <path d="m12 3 9 5-9 5-9-5z" />
          <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
        </svg>
      );
    case 'kiro':
    case 'ghost':
      return (
        <svg {...common}>
          <path d="M6 20V10a6 6 0 0 1 12 0v10l-2.500-2-1.800 2-1.700-2-1.700 2-1.800-2z" />
          <path d="M10 10h.01M14 10h.01" />
        </svg>
      );
    case 'verification':
      return (
        <svg {...common}>
          <path d="M12 3 5 6v5c0 4.500 3 8 7 10 4-2 7-5.500 7-10V6z" />
        </svg>
      );
    case 'engine':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100" />
        </svg>
      );
    case 'support-desk':
      return (
        <svg {...common}>
          <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
          <path d="M4 14h3v5H5a1 1 0 0 1-1-1zM20 14h-3v5h2a1 1 0 0 0 1-1z" />
          <path d="M17 19c0 1.500-2 2-5 2" />
        </svg>
      );
    case 'operations':
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3" />
          <path d="M6 20a6 6 0 0 1 12 0M4 11a2.500 2.500 0 1 1 3-2.500M20 11a2.500 2.500 0 1 0-3-2.500" />
        </svg>
      );
    case 'arrow':
      return (
        <svg {...common} width={16} height={16}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    default: {
      const never: never = name;
      return never;
    }
  }
}
