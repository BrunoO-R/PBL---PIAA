import { type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renderiza modais direto no <body>. Assim o position:fixed nunca fica preso
 * a um elemento ancestral com transform (animações de entrada) e o modal
 * sempre ocupa a tela inteira, em qualquer navegador.
 */
export default function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}
