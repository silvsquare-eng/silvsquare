import { formatAmount } from '@/utils/pricing';

/**
 * Official Saudi Central Bank (SAMA) Saudi Riyal Symbol (U+20C1) rendered as
 * crisp inline SVG so it displays reliably across all iOS, Android, and desktop
 * browsers without tofu/missing-glyph fallbacks.
 */
export function SarSymbol({ className = '' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1124.14 1256.39"
      fill="currentColor"
      aria-hidden="true"
      className={`inline-block h-[0.86em] w-auto align-[-0.1em] shrink-0 ${className}`}
    >
      <path d="M699.62,1113.02h0c-20.06,44.48-33.32,92.75-38.4,143.37l424.51-90.24c20.06-44.47,33.31-92.75,38.4-143.37l-424.51,90.24Z" />
      <path d="M1085.73,895.8c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.33v-135.2l292.27-62.11c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.27V66.13c-50.67,28.45-95.67,66.32-132.25,110.99v403.35l-132.25,28.11V0c-50.67,28.44-95.67,66.32-132.25,110.99v525.69l-295.91,62.88c-20.06,44.47-33.33,92.75-38.42,143.37l334.33-71.05v170.26l-358.3,76.14c-20.06,44.47-33.32,92.75-38.4,143.37l375.04-79.7c30.53-6.35,56.77-24.4,73.83-49.24l68.78-101.97v-.02c7.14-10.55,11.3-23.27,11.3-36.97v-149.98l132.25-28.11v270.4l424.53-90.28Z" />
    </svg>
  );
}

export function SarPrice({
  amount,
  lang = 'ar',
  prefix = '',
  className = '',
}: {
  amount: number;
  lang?: 'ar' | 'en';
  prefix?: string;
  className?: string;
}) {
  const num = formatAmount(amount);
  return (
    <span
      className={`inline-flex items-baseline gap-1 tabular-nums whitespace-nowrap ${className}`}
      dir={lang === 'en' ? 'ltr' : 'rtl'}
    >
      {lang === 'en' ? (
        <>
          {prefix && <span>{prefix}</span>}
          <SarSymbol />
          <span>{num}</span>
        </>
      ) : (
        <>
          {prefix && <span>{prefix}</span>}
          <span>{num}</span>
          <SarSymbol />
        </>
      )}
      <span className="sr-only">{lang === 'en' ? 'SAR' : 'ريال سعودي'}</span>
    </span>
  );
}
