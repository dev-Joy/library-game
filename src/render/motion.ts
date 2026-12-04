/** 접근성: `prefers-reduced-motion` 여부를 안전하게 판별한다. */
export function prefersReducedMotion(): boolean {
  try {
    return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}
