export type HastPropertyValue =
  | string
  | number
  | boolean
  | string[]
  | undefined;

export interface HastTextNode {
  type: "text";
  value: string;
}

export interface HastElementNode {
  type: "element";
  tagName: string;
  properties?: Record<string, HastPropertyValue>;
  children: HastChildNode[];
}

export interface HastParentNode {
  type: string;
  children?: HastChildNode[];
}

export type HastChildNode = HastElementNode | HastTextNode | HastParentNode;

export function isElement(
  node: HastChildNode | undefined,
): node is HastElementNode {
  return node !== undefined && node.type === "element" && "tagName" in node;
}

export function isText(node: HastChildNode | undefined): node is HastTextNode {
  return node !== undefined && node.type === "text" && "value" in node;
}

export function getClassList(node: HastElementNode): string[] {
  const raw = node.properties?.className ?? node.properties?.class;
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === "string");
  }
  if (typeof raw === "string") {
    return raw.split(/\s+/).filter(Boolean);
  }
  return [];
}

export function extractTextContent(node: HastChildNode): string {
  if (isText(node)) {
    return node.value;
  }
  if (!Array.isArray(node.children)) {
    return "";
  }
  return node.children.map((child) => extractTextContent(child)).join("");
}

export function createIconSvg(
  paths: readonly string[],
  className: string,
): HastElementNode {
  return {
    type: "element",
    tagName: "svg",
    properties: {
      className: [className],
      viewBox: "0 0 24 24",
      width: 16,
      height: 16,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      ariaHidden: "true",
    },
    children: paths.map((d) => ({
      type: "element",
      tagName: "path",
      properties: { d },
      children: [],
    })),
  };
}

export function visitParent(
  parent: HastParentNode,
  transform: (node: HastElementNode) => HastElementNode | null,
  recurseIntoReplacement = true,
): void {
  if (!Array.isArray(parent.children)) {
    return;
  }

  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (!child) {
      continue;
    }
    if (isElement(child)) {
      const replacement = transform(child);
      if (replacement) {
        parent.children[i] = replacement;
        if (recurseIntoReplacement) {
          visitParent(replacement, transform, recurseIntoReplacement);
        }
        continue;
      }
    }
    visitParent(child, transform, recurseIntoReplacement);
  }
}
