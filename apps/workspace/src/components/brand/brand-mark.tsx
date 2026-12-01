import Image from 'next/image';

/** The official Lathe mark (`public/brand/lathe-mark.png`, 512 px source). */
export function BrandMark({ size = 36 }: { readonly size?: number }) {
  return (
    <Image
      src="/brand/lathe-mark.png"
      alt="Lathe mark"
      width={size}
      height={size}
      priority
      style={{ height: 'auto', mixBlendMode: 'lighten' }}
    />
  );
}
