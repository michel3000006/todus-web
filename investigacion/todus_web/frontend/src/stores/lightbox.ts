import { create } from 'zustand';

export interface LightboxImage {
  src: string;
  alt: string | null;
}

interface LightboxState {
  image: LightboxImage | null;
  open: (image: LightboxImage) => void;
  close: () => void;
}

export const useLightboxStore = create<LightboxState>(set => ({
  image: null,
  open: image => set({ image }),
  close: () => set({ image: null }),
}));

export function openImageLightbox(image: LightboxImage): void {
  useLightboxStore.getState().open(image);
}
