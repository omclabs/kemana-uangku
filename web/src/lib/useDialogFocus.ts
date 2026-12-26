import { useEffect } from 'react';

/** Moves focus into a dialog when it opens and back to the opener when it closes. */
export function useDialogFocus(initialFocusId: string): void {
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    document.getElementById(initialFocusId)?.focus();
    return () => opener?.focus();
  }, [initialFocusId]);
}
