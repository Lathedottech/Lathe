/**
 * The Lathe logo, from the brand artwork in `public/brand/lathe-logo.png` (512 x 512).
 * It is decorative everywhere it appears: the wordmark or heading next to it already names Lathe,
 * so the image has an empty alt text and screen readers skip it.
 */
export interface LogoMarkProps {
  readonly size?: number;
  readonly className?: string | undefined;
}

export const LOGO_SRC = '/brand/lathe-logo.png';

export function LogoMark({ size = 32, className }: LogoMarkProps) {
  return (
    <img src={LOGO_SRC} width={size} height={size} alt="" decoding="async" className={className} />
  );
}
