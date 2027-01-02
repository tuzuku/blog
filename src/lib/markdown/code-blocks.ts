import type { RehypePlugin, ShikiConfig } from "@astrojs/markdown-remark";
import {
  createIconSvg,
  getClassList,
  type HastElementNode,
  type HastParentNode,
  visitParent,
} from "./hast-utils";

export const codeHighlightConfig: ShikiConfig = {
  themes: {
    light: {
      name: "yantu",
      type: "light",
      colors: {
        "editor.foreground": "#252525",
        "editor.background": "#F6F6F5",
      },
      tokenColors: [
        { scope: "comment", settings: { foreground: "#67746E" } },
        {
          scope: [
            "keyword",
            "storage",
            "constant.language",
            "constant.numeric",
          ],
          settings: { foreground: "#2058A9" },
        },
        {
          scope: [
            "entity.name.function",
            "support.function",
            "entity.name.tag",
          ],
          settings: { foreground: "#A3462A" },
        },
        {
          scope: [
            "string",
            "storage.type.annotation",
            "punctuation.definition.annotation",
          ],
          settings: { foreground: "#266541" },
        },
      ],
    },
    dark: "vitesse-dark",
  },
  defaultColor: false,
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
            tagName: "span",
            properties: { role: "status", dataCopyLabel: "" },
            children: [],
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
                "code-copy-icon code-copy-icon-copy",
              ),
              createIconSvg(
                ["M20 6 9 17l-5-5"],
                "code-copy-icon code-copy-icon-check",
              ),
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
