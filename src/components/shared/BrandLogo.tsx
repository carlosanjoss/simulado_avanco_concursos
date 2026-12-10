import Image from 'next/image';

export function BrandLogo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <span className={['brand-logo', compact && 'brand-logo--compact', light && 'brand-logo--on-dark'].filter(Boolean).join(' ')}>
      <Image
        src="/images/avanco-logo.png"
        alt="Avanço Simulados"
        width={147}
        height={49}
        className="h-auto"
      />
    </span>
  );
}
