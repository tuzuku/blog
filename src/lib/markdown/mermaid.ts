import type { RehypePlugin } from "@astrojs/markdown-remark";
import {
  extractTextContent,
  getClassList,
  type HastElementNode,
  type HastParentNode,
  isElement,
  visitParent,
} from "./hast-utils";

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
