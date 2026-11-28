import { atom } from 'nanostores';
import { useStore } from '@nanostores/react';

export type PrintType = 'plain' | 'custom_logo';

export interface QuoteCartItem {
  key: string;
  id: string;
  name: string;
  category: string;
  image?: string;
  quantity: number;
  printType: PrintType;
  optionsSummary?: string;
  lang: 'ar' | 'en';
}

const STORAGE_KEY = 'ss_quote_cart_v1';

function loadInitialItems(): QuoteCartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistItems(items: QuoteCartItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export const quoteCartItems = atom<QuoteCartItem[]>([]);
export const isQuoteDrawerOpen = atom<boolean>(false);

let hydrated = false;

export function hydrateQuoteCart() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  quoteCartItems.set(loadInitialItems());
}

export function openQuoteDrawer() {
  hydrateQuoteCart();
  isQuoteDrawerOpen.set(true);
}

export function closeQuoteDrawer() {
  isQuoteDrawerOpen.set(false);
}

export function addToQuoteCart(item: Omit<QuoteCartItem, 'key'>) {
  hydrateQuoteCart();
  const key = `${item.id}::${item.printType}::${item.optionsSummary || ''}`;
  const current = quoteCartItems.get();
  const existingIdx = current.findIndex((x) => x.key === key);

  let next: QuoteCartItem[];
  if (existingIdx !== -1) {
    next = current.map((x, idx) =>
      idx === existingIdx ? { ...x, quantity: x.quantity + item.quantity } : x
    );
  } else {
    next = [{ ...item, key }, ...current];
  }

  quoteCartItems.set(next);
  persistItems(next);
}

export function updateQuoteItemQty(key: string, quantity: number) {
  const safeQty = Math.max(1, Math.min(99999, Math.floor(quantity || 1)));
  const next = quoteCartItems.get().map((x) => (x.key === key ? { ...x, quantity: safeQty } : x));
  quoteCartItems.set(next);
  persistItems(next);
}

export function updateQuoteItemPrint(key: string, printType: PrintType) {
  const next = quoteCartItems.get().map((x) => (x.key === key ? { ...x, printType } : x));
  quoteCartItems.set(next);
  persistItems(next);
}

export function removeQuoteItem(key: string) {
  const next = quoteCartItems.get().filter((x) => x.key !== key);
  quoteCartItems.set(next);
  persistItems(next);
}

export function clearQuoteCart() {
  quoteCartItems.set([]);
  persistItems([]);
}

export function useQuoteCart() {
  const items = useStore(quoteCartItems);
  const isOpen = useStore(isQuoteDrawerOpen);
  const totalCount = items.length;
  return {
    items,
    isOpen,
    totalCount,
    hydrateQuoteCart,
    openQuoteDrawer,
    closeQuoteDrawer,
    addToQuoteCart,
    updateQuoteItemQty,
    updateQuoteItemPrint,
    removeQuoteItem,
    clearQuoteCart,
  };
}
