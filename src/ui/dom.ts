/** 경량 DOM 생성 헬퍼. */
export interface ElProps {
  className?: string;
  text?: string;
  title?: string;
  disabled?: boolean;
  attrs?: Record<string, string | number | boolean | undefined>;
  style?: Partial<CSSStyleDeclaration>;
  onClick?: (event: MouseEvent) => void;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElProps = {},
  children: Array<Node | string> = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.className) {
    node.className = props.className;
  }
  if (props.text !== undefined) {
    node.textContent = props.text;
  }
  if (props.title !== undefined) {
    node.title = props.title;
  }
  if (props.disabled !== undefined) {
    (node as HTMLButtonElement).disabled = props.disabled;
  }
  if (props.attrs) {
    for (const [key, value] of Object.entries(props.attrs)) {
      if (value !== undefined) {
        node.setAttribute(key, String(value));
      }
    }
  }
  if (props.style) {
    Object.assign(node.style, props.style);
  }
  if (props.onClick) {
    const handler = props.onClick;
    node.addEventListener("click", (event) => {
      handler(event as MouseEvent);
    });
  }
  for (const child of children) {
    node.append(child);
  }
  return node;
}

/** 모달 내부 포커스를 순환시킨다(Tab/Shift+Tab). */
export function trapFocus(container: HTMLElement, event: KeyboardEvent): void {
  if (event.key !== "Tab") {
    return;
  }
  const focusable = Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((node) => node.offsetParent !== null);
  if (focusable.length === 0) {
    return;
  }
  const first = focusable[0]!;
  const last = focusable[focusable.length - 1]!;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
