import type { RehypePlugin } from "@astrojs/markdown-remark";

type HastPropertyValue = string | number | boolean | string[] | undefined;

interface HastTextNode {
  type: "text";
  value: string;
}

interface HastElementNode {
  type: "element";
  tagName: string;
  properties?: Record<string, HastPropertyValue>;
  children: HastChildNode[];
}

interface HastParentNode {
  type: string;
  children?: HastChildNode[];
}

type HastChildNode = HastElementNode | HastTextNode | HastParentNode;

type CalloutType = "note" | "tip" | "important" | "warning" | "caution";

interface CalloutMeta {
  defaultTitle: string;
  iconPaths: string[];
}

const CALLOUT_META: Record<CalloutType, CalloutMeta> = {
  note: {
    defaultTitle: "说明",
    iconPaths: [
      "M12 16v-4",
      "M12 8h.01",
      "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
    ],
  },
  tip: {
    defaultTitle: "技巧",
    iconPaths: [
      "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5",
      "M9 18h6",
      "M10 22h4",
    ],
  },
  important: {
    defaultTitle: "重要",
    iconPaths: [
      "M12 9v4",
      "M12 17h.01",
      "M4.5 3h15A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-15A1.5 1.5 0 0 1 4.5 3Z",
    ],
  },
  warning: {
    defaultTitle: "警告",
    iconPaths: [
      "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z",
      "M12 9v4",
      "M12 17h.01",
    ],
  },
  caution: {
    defaultTitle: "注意",
    iconPaths: [
      "M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86L7.86 2Z",
      "M12 8v4",
      "M12 16h.01",
    ],
  },
};

const CALLOUT_MARKER_REGEX =
  /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\r\n]*))?(?:\r?\n|$)/i;

function isElement(node: HastChildNode | undefined): node is HastElementNode {
  return node !== undefined && node.type === "element" && "tagName" in node;
}

function isText(node: HastChildNode | undefined): node is HastTextNode {
  return node !== undefined && node.type === "text" && "value" in node;
}

function getClassList(node: HastElementNode): string[] {
  const raw = node.properties?.className ?? node.properties?.class;
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === "string");
  }
  if (typeof raw === "string") {
    return raw.split(/\s+/).filter(Boolean);
  }
  return [];
}

function extractTextContent(node: HastChildNode): string {
  if (isText(node)) {
    return node.value;
  }
  if (!Array.isArray(node.children)) {
    return "";
  }
  return node.children.map((child) => extractTextContent(child)).join("");
}

function createIconSvg(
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

function transformBlockquoteToCallout(
  node: HastElementNode,
): HastElementNode | null {
  const firstParagraphIndex = node.children.findIndex(
    (child) => isElement(child) && child.tagName === "p",
  );
  if (firstParagraphIndex === -1) {
    return null;
  }

  const firstParagraph = node.children[firstParagraphIndex];
  if (!isElement(firstParagraph)) {
    return null;
  }

  const firstInline = firstParagraph.children[0];
  if (!isText(firstInline)) {
    return null;
  }

  const match = CALLOUT_MARKER_REGEX.exec(firstInline.value);
  if (!match) {
    return null;
  }

  const rawType = match[1]?.toLowerCase() as CalloutType | undefined;
  if (!rawType || !(rawType in CALLOUT_META)) {
    return null;
  }

  const meta = CALLOUT_META[rawType];
  const customTitle = match[2]?.trim();
  const titleText =
    customTitle && customTitle.length > 0 ? customTitle : meta.defaultTitle;

  const remainderText = firstInline.value.slice(match[0].length);
  const updatedFirstParagraphChildren = [...firstParagraph.children];
  if (remainderText.length > 0) {
    updatedFirstParagraphChildren[0] = {
      type: "text",
      value: remainderText,
    };
  } else {
    updatedFirstParagraphChildren.shift();
    if (
      updatedFirstParagraphChildren[0] &&
      isElement(updatedFirstParagraphChildren[0]) &&
      updatedFirstParagraphChildren[0].tagName === "br"
    ) {
      updatedFirstParagraphChildren.shift();
    }
  }

  const contentChildren: HastChildNode[] = [];
  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i];
    if (!child) {
      continue;
    }
    if (i === firstParagraphIndex) {
      if (updatedFirstParagraphChildren.length > 0) {
        contentChildren.push({
          ...firstParagraph,
          children: updatedFirstParagraphChildren,
        });
      }
      continue;
    }
    if (isText(child) && child.value.trim() === "") {
      continue;
    }
    contentChildren.push(child);
  }

  return {
    type: "element",
    tagName: "aside",
    properties: {
      className: ["callout", `callout-${rawType}`],
      dataCallout: rawType,
      ariaLabel: titleText,
    },
    children: [
      {
        type: "element",
        tagName: "div",
        properties: {
          className: ["callout-title"],
        },
        children: [
          {
            type: "element",
            tagName: "span",
            properties: {
              className: ["callout-icon"],
              ariaHidden: "true",
            },
            children: [createIconSvg(meta.iconPaths, "callout-icon-svg")],
          },
          {
            type: "element",
            tagName: "span",
            properties: {
              className: ["callout-label"],
            },
            children: [{ type: "text", value: titleText }],
          },
        ],
      },
      {
        type: "element",
        tagName: "div",
        properties: {
          className: ["callout-content"],
        },
        children: contentChildren,
      },
    ],
  };
}

function visitParent(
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

export const rehypeCallouts: RehypePlugin<[]> = () => {
  return (tree) => {
    visitParent(tree as unknown as HastParentNode, (node) => {
      if (node.tagName === "blockquote") {
        return transformBlockquoteToCallout(node);
      }
      return null;
    });
  };
};

function transformPreToMermaid(node: HastElementNode): HastElementNode | null {
  if (node.tagName !== "pre" || node.children.length !== 1) {
    return null;
  }
  const codeNode = node.children[0];
  if (!isElement(codeNode) || codeNode.tagName !== "code") {
    return null;
  }
  const classes = getClassList(codeNode);
  if (!classes.includes("language-mermaid")) {
    return null;
  }

  const rawSource = extractTextContent(codeNode).replace(/\r?\n$/, "");

  return {
    type: "element",
    tagName: "div",
    properties: {
      className: ["mermaid-diagram"],
      dataMermaidDiagram: "",
      dataMermaidSource: rawSource,
      role: "figure",
      ariaLabel: "Mermaid 图表",
    },
    children: [
      {
        type: "element",
        tagName: "pre",
        properties: {
          className: ["mermaid-fallback"],
          dataPagefindIgnore: "",
        },
        children: [
          {
            type: "element",
            tagName: "code",
            properties: {},
            children: [{ type: "text", value: rawSource }],
          },
        ],
      },
    ],
  };
}

export const rehypeMermaid: RehypePlugin<[]> = () => {
  return (tree) => {
    visitParent(
      tree as unknown as HastParentNode,
      (node) => {
        if (node.tagName === "pre") {
          return transformPreToMermaid(node);
        }
        return null;
      },
      false,
    );
  };
};

const LANGUAGE_LABELS: Record<string, string> = {
  astro: "Astro",
  bash: "Bash",
  c: "C",
  cpp: "C++",
  css: "CSS",
  diff: "Diff",
  dockerfile: "Dockerfile",
  go: "Go",
  graphql: "GraphQL",
  html: "HTML",
  ini: "INI",
  java: "Java",
  javascript: "JavaScript",
  js: "JavaScript",
  json: "JSON",
  jsonc: "JSONC",
  jsx: "JSX",
  kotlin: "Kotlin",
  latex: "LaTeX",
  markdown: "Markdown",
  md: "Markdown",
  mdx: "MDX",
  plaintext: "Text",
  py: "Python",
  python: "Python",
  rs: "Rust",
  rust: "Rust",
  scss: "SCSS",
  sh: "Shell",
  shell: "Shell",
  sql: "SQL",
  swift: "Swift",
  text: "Text",
  toml: "TOML",
  ts: "TypeScript",
  tsx: "TSX",
  txt: "Text",
  typescript: "TypeScript",
  xml: "XML",
  yaml: "YAML",
  yml: "YAML",
  zsh: "Zsh",
};

function formatLanguageLabel(language: string): string {
  const normalized = language.trim().toLowerCase();
  if (!normalized) {
    return "Text";
  }
  return LANGUAGE_LABELS[normalized] ?? language.trim().toUpperCase();
}

function getPreLanguage(node: HastElementNode): string {
  const raw =
    node.properties?.dataLanguage ?? node.properties?.["data-language"];
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim();
  }
  return "plaintext";
}

function transformShikiPreToCodeBlock(
  node: HastElementNode,
): HastElementNode | null {
  if (node.tagName !== "pre") {
    return null;
  }
  const classes = getClassList(node);
  if (!classes.includes("astro-code")) {
    return null;
  }

  const language = getPreLanguage(node);
  const label = formatLanguageLabel(language);

  return {
    type: "element",
    tagName: "div",
    properties: {
      className: ["code-block"],
      dataCodeBlock: "",
      dataLanguage: language,
    },
    children: [
      {
        type: "element",
        tagName: "div",
        properties: {
          className: ["code-block-header"],
          dataPagefindIgnore: "",
        },
        children: [
          {
            type: "element",
            tagName: "span",
            properties: {
              className: ["code-block-lang"],
              dataCodeLang: "",
            },
            children: [{ type: "text", value: label }],
          },
          {
            type: "element",
            tagName: "button",
            properties: {
              type: "button",
              className: ["code-copy-button"],
              dataCodeCopy: "",
              ariaLabel: "复制代码",
            },
            children: [
              createIconSvg(
                [
                  "M9 9a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V9Z",
                  "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
                ],
                "code-copy-icon",
              ),
              {
                type: "element",
                tagName: "span",
                properties: {
                  dataCopyLabel: "",
                },
                children: [{ type: "text", value: "复制" }],
              },
            ],
          },
        ],
      },
      node,
    ],
  };
}

export const rehypeCodeBlocks: RehypePlugin<[]> = () => {
  return (tree) => {
    visitParent(
      tree as unknown as HastParentNode,
      (node) => {
        if (node.tagName === "pre") {
          return transformShikiPreToCodeBlock(node);
        }
        return null;
      },
      false,
    );
  };
};
