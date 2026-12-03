import { useEffect, useRef, type ReactNode } from 'react';
import { X, type LucideIcon } from 'lucide-react';

export function StripePageHeader({
  title,
  subtitle,
  badge,
  secondaryActions,
  primaryAction,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  secondaryActions?: ReactNode;
  primaryAction?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-[#E3E8EE]">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A2540] tracking-tight">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="text-xs sm:text-[13px] text-[#596780] leading-relaxed">{subtitle}</p>}
      </div>
      {(secondaryActions || primaryAction) && (
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {secondaryActions}
          {primaryAction}
        </div>
      )}
    </div>
  );
}

export function StripeMetricCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  active = false,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  active?: boolean;
  onClick?: () => void;
}) {
  const toneStyles: Record<string, string> = {
    default: 'text-[#596780] bg-[#F1F5F9]',
    accent: 'text-[#E86011] bg-[#FFF3EB]',
    success: 'text-[#0E9F6E] bg-[#ECFDF5]',
    warning: 'text-[#D97706] bg-[#FFFBEB]',
    danger: 'text-[#DC2626] bg-[#FEF2F2]',
  };

  const isInteractive = typeof onClick === 'function';
  const Comp = isInteractive ? 'button' : 'div';

  return (
    <Comp
      type={isInteractive ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={isInteractive ? active : undefined}
      className={`w-full text-start bg-white rounded-xl border p-4 transition-all duration-150 shadow-[0_1px_2px_rgba(10,37,64,0.04)] ${
        active
          ? 'border-[#E86011] ring-2 ring-[#E86011]/20 bg-[#FFFBF8]'
          : 'border-[#E3E8EE]'
      } ${
        isInteractive
          ? 'cursor-pointer hover:border-[#CBD5E1] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E86011]/30'
          : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-[#596780]">{label}</span>
        {Icon && (
          <span className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${toneStyles[tone]}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-2 text-2xl font-bold text-[#0A2540] tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-[11px] text-[#697386] truncate">{hint}</div>}
    </Comp>
  );
}

export function StripeBadge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
    success: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    danger: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    accent: 'bg-[#FFF3EB] text-[#C2410C] border-[#FED7AA]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function StripeSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E86011]/40 disabled:opacity-50 ${
        checked ? 'bg-[#0E9F6E]' : 'bg-[#CBD5E1]'
      }`}
    >
      <span
        className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          checked ? '-translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

/**
 * Stripe-style Slide-Over Detail Drawer built on native <dialog closedby="any">
 * with mandatory Safari backdrop-click light-dismiss fallback (Modern Web Guidance).
 */
export function StripeDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  widthClass = 'max-w-[520px]',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  widthClass?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => onClose();
    dialog.addEventListener('close', handleNativeClose);

    let handleBackdropClick: ((event: MouseEvent) => void) | null = null;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isInside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isInside) dialog.close();
      };
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (handleBackdropClick) dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-label={title}
      className={`ss-quote-drawer m-0 mr-auto ml-0 p-0 h-[100dvh] max-h-[100dvh] w-full ${widthClass} bg-white shadow-2xl border-0 overflow-hidden`}
    >
      <div className="flex flex-col h-full bg-white" dir="rtl">
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[#E3E8EE] bg-[#F7F9FC]">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#0A2540] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#596780] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-[#596780] hover:text-[#0A2540] hover:bg-[#E3E8EE]/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">{children}</div>

        {footer && (
          <div className="px-6 py-4 border-t border-[#E3E8EE] bg-[#F7F9FC] flex items-center justify-between gap-3">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}

/**
 * Large Centered Modal built on native <dialog closedby="any">
 * with Safari backdrop-click light-dismiss fallback — spacious and high-readability.
 */
export function StripeModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-4xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => onClose();
    dialog.addEventListener('close', handleNativeClose);

    let handleBackdropClick: ((event: MouseEvent) => void) | null = null;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isInside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isInside) dialog.close();
      };
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (handleBackdropClick) dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-label={title}
      className={`m-auto p-0 w-[94vw] ${maxWidthClass} max-h-[92dvh] rounded-2xl bg-white shadow-2xl border border-[#E3E8EE] overflow-hidden backdrop:bg-[#0A2540]/60 backdrop:backdrop-blur-[2px]`}
    >
      <div className="flex flex-col max-h-[92dvh] bg-white" dir="rtl">
        <div className="flex items-start justify-between gap-4 px-6 sm:px-8 py-5 border-b border-[#E3E8EE] bg-[#F7F9FC]">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-[#0A2540] leading-snug">{title}</h2>
            {subtitle && <p className="text-sm text-[#596780] mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl text-[#596780] hover:text-[#0A2540] hover:bg-[#E3E8EE]/70 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6">{children}</div>

        {footer && (
          <div className="px-6 sm:px-8 py-4 border-t border-[#E3E8EE] bg-[#F7F9FC] flex items-center justify-between gap-3">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
