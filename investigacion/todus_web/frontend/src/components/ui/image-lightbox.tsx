import { useEffect } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { X } from 'lucide-react';
import { openImageLightbox, useLightboxStore } from '@/stores/lightbox';

/** Visor global: cualquier imagen de la app se abre ampliada al pulsarla. */
export function ImageLightbox() {
  const image = useLightboxStore(state => state.image);
  const close = useLightboxStore(state => state.close);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      if (target.closest('[data-image-lightbox]')) return;
      const src = target.currentSrc || target.src;
      if (!src) return;
      event.preventDefault();
      event.stopPropagation();
      openImageLightbox({ src, alt: target.alt || null });
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, []);

  return (
    <Dialog open={image !== null} onClose={close} className="relative z-[100]">
      <div className="fixed inset-0 bg-black/90 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4 sm:p-8">
        {image ? (
          <DialogPanel
            data-image-lightbox
            className="flex max-h-full max-w-full items-center justify-center outline-none"
          >
            <DialogTitle className="sr-only">{image.alt ?? 'Foto ampliada'}</DialogTitle>
            <img
              src={image.src}
              alt={image.alt ?? 'Foto ampliada'}
              draggable={false}
              className="h-[75dvh] w-[92vw] max-h-[88dvh] max-w-[92vw] cursor-default select-none object-contain"
            />
          </DialogPanel>
        ) : null}
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Cerrar foto"
        className="fixed right-4 top-4 z-10 rounded-full bg-black/60 p-2.5 text-white transition-colors hover:bg-black/80 focus-visible:outline-white"
      >
        <X size={22} aria-hidden="true" />
      </button>
    </Dialog>
  );
}
