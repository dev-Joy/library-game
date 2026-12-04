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
