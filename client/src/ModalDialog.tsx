import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

type ModalDialogProps = {
  children: ReactNode;
  onClose: () => void;
  labelledBy?: string;
  ariaLabel?: string;
  maxWidth?: number;
  className?: string;
};

const supportsNativeClosedBy =
  typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

/**
 * Modal nativo baseado em <dialog> + showModal().
 * Renderiza na Top Layer (#top-layer) do navegador, ficando 100% imune a
 * transform/filter/contain/overflow/z-index em ancestrais (inclusive em <body>
 * ou <html> injetados por extensões do navegador) e sempre centralizado no viewport.
 */
export default function ModalDialog({
  children,
  onClose,
  labelledBy,
  ariaLabel,
  maxWidth = 560,
  className = '',
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closingFromUnmountRef = useRef(false);

  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    closingFromUnmountRef.current = false;
    if (!dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) {
        closingFromUnmountRef.current = true;
        dialog.close();
      }
    };
  }, []);

  // Fallback de light-dismiss para navegadores sem suporte a <dialog closedby="any"> (ex.: Safari)
  useEffect(() => {
    if (supportsNativeClosedBy) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = event.target === dialog && isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && event.target === dialog && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const style = { '--dialog-max-width': `${maxWidth}px` } as CSSProperties;

  return createPortal(
    <dialog
      ref={dialogRef}
      className={`piaa-dialog ${className}`.trim()}
      style={style}
      aria-labelledby={labelledBy}
      aria-label={!labelledBy ? ariaLabel : undefined}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={event => {
        const dialog = dialogRef.current;
        if (!dialog || event.target !== dialog) return;
        if (dialog.open || !dialog.isConnected || closingFromUnmountRef.current) return;
        onCloseRef.current();
      }}
    >
      {children}
    </dialog>,
    document.body,
  );
}

