import { atom } from 'nanostores';
import { useStore } from '@nanostores/react';

export const isModalOpen = atom(false);

export function openModal() {
  isModalOpen.set(true);
  document.body.style.overflow = 'hidden';
}

export function closeModal() {
  isModalOpen.set(false);
  document.body.style.overflow = '';
}

export function useModal() {
  const isOpen = useStore(isModalOpen);
  return { isOpen, openModal, closeModal };
}
