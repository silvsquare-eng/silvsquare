import { useEffect, useState } from 'react';
import { SITE_CONFIG, getRepNumber, normalizeSaudiPhone } from '@/config/site';
import { ensureLiveOverridesLoaded } from '@/stores/liveOverrides';

/**
 * Returns the active sales rep WhatsApp number, keeping SSR hydration safe
 * while immediately syncing with URL/localStorage, Layout rep updates, and live D1 reps.
 */
export function useRepNumber(): string {
  const [phoneNumber, setPhoneNumber] = useState<string>(() =>
    normalizeSaudiPhone(SITE_CONFIG.links?.whatsapp || '966542966582')
  );

  useEffect(() => {
    const syncRepNumber = () => {
      setPhoneNumber(getRepNumber());
    };

    ensureLiveOverridesLoaded();
    syncRepNumber();
    window.addEventListener('sales-rep-updated', syncRepNumber);
    window.addEventListener('storage', syncRepNumber);
    return () => {
      window.removeEventListener('sales-rep-updated', syncRepNumber);
      window.removeEventListener('storage', syncRepNumber);
    };
  }, []);

  return phoneNumber;
}
