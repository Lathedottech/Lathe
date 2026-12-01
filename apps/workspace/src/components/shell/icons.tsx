import type { ReactNode } from 'react';

/** Line icons (24 px grid, 1.6 stroke). Decorative: the label next to each one names it. */
function Icon({ children }: { readonly children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const PATHS: Readonly<Record<string, ReactNode>> = {
  '/overview': <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z" />,
  '/projects': (
    <path d="M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h8A1.5 1.5 0 0 1 20.5 9.5V17A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17z" />
  ),
  '/specifications': (
    <>
      <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z" />
      <path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5" />
    </>
  ),
  '/runs': (
    <>
      <path d="M20 12a8 8 0 1 1-2.5-5.8" />
      <path d="M20 4v4h-4M10.5 9.5v5l4-2.5z" />
    </>
  ),
  '/agents': (
    <>
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 6.5a3 3 0 0 1 0 5.5M17.5 14.5a5.5 5.5 0 0 1 3 4.5" />
    </>
  ),
  '/verification': (
    <>
      <path d="M12 3.5 5 6v5.5c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </>
  ),
  '/deliveries': (
    <>
      <path d="M12 3.5 4 7.5v9l8 4 8-4v-9z" />
      <path d="m4 7.5 8 4 8-4M12 11.5v9" />
    </>
  ),
  '/settings': (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" />
    </>
  ),
};

/** The icon of a Workspace section, by its `href`. */
export function SectionIcon({ href }: { readonly href: string }) {
  const paths = PATHS[href];
  return paths === undefined ? null : <Icon>{paths}</Icon>;
}

/** Small "opens elsewhere" arrow for external links. */
export function ExternalIcon() {
  return (
    <Icon>
      <path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10" />
    </Icon>
  );
}

/** Support Desk: a headset. */
export function SupportDeskIcon() {
  return (
    <Icon>
      <path d="M4.5 13v-1.5a7.5 7.5 0 0 1 15 0V13M4.5 13h2.5v4.5H5.5a1 1 0 0 1-1-1zM19.5 13H17v4.5h1.5a1 1 0 0 0 1-1zM17 18.5c0 1-1.5 1.5-4 1.5" />
    </Icon>
  );
}

/** Team Operations: people. */
export function TeamOperationsIcon() {
  return (
    <Icon>
      <circle cx="12" cy="8.5" r="3" />
      <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0M4 11.5a2.2 2.2 0 1 1 2-3M20 11.5a2.2 2.2 0 1 0-2-3" />
    </Icon>
  );
}
