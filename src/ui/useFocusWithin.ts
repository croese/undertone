/**
 * True while keyboard focus is inside any element matching `selector` (e.g. a StaffEntry). Listens to
 * focusin/focusout on the document, so it works across components without shared state.
 */
import { useEffect, useState } from 'react';

export function useFocusWithin(selector: string): boolean {
  const [inside, setInside] = useState(false);
  useEffect(() => {
    const update = () => {
      setInside(!!document.activeElement?.closest(selector));
    };
    // focusout fires before the next element is focused; check after the browser settles focus.
    const onFocusOut = () => {
      setTimeout(update, 0);
    };
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', onFocusOut);
    update();
    return () => {
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, [selector]);
  return inside;
}
