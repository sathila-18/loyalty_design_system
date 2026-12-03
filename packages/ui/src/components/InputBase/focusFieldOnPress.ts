import type { MouseEvent } from 'react';

/** What takes its own press inside a field's box: controls (the password eye, the country selector) and open menus. */
const OWN_PRESS = 'a, button, input, label, select, textarea, [tabindex], [popover]';

/**
 * A press anywhere in a text field's box focuses its input, not only a press on the input itself, which is smaller
 * than the box (the padding, icons, prefix and suffix are around it). For the box's `onMouseDown`. Internal.
 */
export function focusFieldOnPress(event: MouseEvent<HTMLElement>, inputId: string) {
  const box = event.currentTarget;
  const target = event.target as Element;
  if (event.button !== 0 || event.defaultPrevented || !box.contains(target)) return;
  // `closest` can also find something around the field (a side sheet's panel has a tabindex), which doesn't count.
  const own = target.closest(OWN_PRESS);
  if (own && own !== box && box.contains(own)) return;
  const input = box.ownerDocument.getElementById(inputId) as HTMLInputElement | HTMLTextAreaElement | null;
  if (!input || input.disabled) return;
  // Otherwise the browser moves focus to what was pressed, after this.
  event.preventDefault();
  input.focus();
}
