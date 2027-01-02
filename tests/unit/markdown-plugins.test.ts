import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { describe, expect, it } from "vitest";
import {
  rehypeCallouts,
  rehypeCodeBlocks,
  rehypeMermaid,
} from "../../src/lib/markdown";
import { codeHighlightConfig } from "../../src/lib/markdown/code-blocks";
import type {
  HastElementNode,
  HastParentNode,
} from "../../src/lib/markdown/hast-utils";

function runPlugin(
  plugin: () => (tree: unknown) => void,
  tree: HastParentNode,
): HastParentNode {
  const transformer = plugin();
  transformer(tree);
  return tree;
}

describe("markdown rehype plugins", () => {
  it("transforms GFM callout blockquotes into semantic <aside> callouts with default and custom titles", () => {
    const tree: HastParentNode = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "blockquote",
          properties: {},
          children: [
            {
              type: "element",
              tagName: "p",
              properties: {},
              children: [
                { type: "text", value: "[!TIP] 写作小技巧\n正文内容" },
              ],
            },
          ],
        },
        {
          type: "element",
          tagName: "blockquote",
          properties: {},
          children: [
            {
              type: "element",
              tagName: "p",
              properties: {},
              children: [{ type: "text", value: "[!WARNING]\n高危操作提示" }],
            },
          ],
        },
        {
          type: "element",
          tagName: "blockquote",
          properties: {},
          children: [
            {
              type: "element",
              tagName: "p",
              properties: {},
              children: [{ type: "text", value: "普通引用不应被转换" }],
            },
          ],
        },
      ],
    };

    runPlugin(rehypeCallouts as unknown as () => (t: unknown) => void, tree);

    const [tipNode, warningNode, regularQuote] =
      tree.children as HastElementNode[];
    expect(tipNode?.tagName).toBe("aside");
    expect(tipNode?.properties?.dataCallout).toBe("tip");
    expect(tipNode?.properties?.ariaLabel).toBe("写作小技巧");

    expect(warningNode?.tagName).toBe("aside");
    expect(warningNode?.properties?.dataCallout).toBe("warning");
    expect(warningNode?.properties?.ariaLabel).toBe("警告");

    expect(regularQuote?.tagName).toBe("blockquote");
  });

  it("wraps Shiki astro-code <pre> blocks with language label and copy button while leaving plain <pre> untouched", () => {
    const tree: HastParentNode = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "pre",
          properties: {
            className: ["astro-code", "vitesse-light"],
            dataLanguage: "ts",
          },
          children: [
            {
              type: "element",
              tagName: "code",
              properties: {},
              children: [{ type: "text", value: "const x = 1;" }],
            },
          ],
        },
        {
          type: "element",
          tagName: "pre",
          properties: { className: ["plain-pre"] },
          children: [{ type: "text", value: "plain" }],
        },
      ],
    };

    runPlugin(rehypeCodeBlocks as unknown as () => (t: unknown) => void, tree);

    const [wrapped, plain] = tree.children as HastElementNode[];
    expect(wrapped?.tagName).toBe("div");
    expect(wrapped?.properties?.className).toEqual(["code-block"]);
    expect(wrapped?.properties?.dataLanguage).toBe("ts");

    const header = wrapped?.children[0] as HastElementNode;
    expect(header.properties?.dataPagefindIgnore).toBe("");
    const langSpan = header.children[0] as HastElementNode;
    expect(langSpan.children[0]).toEqual({ type: "text", value: "TypeScript" });
    const status = header.children[1] as HastElementNode;
    expect(status.properties?.role).toBe("status");
    expect(status.children).toHaveLength(0);
    const copyButton = header.children[2] as HastElementNode;
    expect(copyButton.tagName).toBe("button");
    expect(copyButton.properties?.dataCodeCopy).toBe("");
    expect(copyButton.properties?.ariaLabel).toBe("复制代码");

    expect(plain?.tagName).toBe("pre");
  });

  it("highlights Java annotations, keywords and methods and preserves source whitespace", async () => {
    const processor = await createMarkdownProcessor({
      shikiConfig: codeHighlightConfig,
      rehypePlugins: [rehypeCodeBlocks],
    });
    const source = "@Transactional\npublic void consume() {\n\n    return;\n}";
    const { code } = await processor.render(`~~~java\n${source}\n~~~`);
    expect(code).toMatch(/--shiki-light:#266541[^>]*>Transactional/);
    expect(code).toMatch(/--shiki-light:#2058A9[^>]*>public/);
    expect(code).toMatch(/--shiki-light:#A3462A[^>]*> consume/);
    const codeBody = code.match(/<code>([\s\S]*?)<\/code>/)?.[1];
    expect(codeBody?.replace(/<[^>]+>/g, "")).toBe(source);
  });

  it("transforms language-mermaid code fences into data-mermaid-diagram containers with fallback <pre>", () => {
    const diagramSource = "graph TD\n  A --> B\n";
    const tree: HastParentNode = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "pre",
          properties: {},
          children: [
            {
              type: "element",
              tagName: "code",
              properties: { className: ["language-mermaid"] },
              children: [{ type: "text", value: diagramSource }],
            },
          ],
        },
      ],
    };

    runPlugin(rehypeMermaid as unknown as () => (t: unknown) => void, tree);

    const [mermaidNode] = tree.children as HastElementNode[];
    expect(mermaidNode?.tagName).toBe("div");
    expect(mermaidNode?.properties?.className).toEqual(["mermaid-diagram"]);
    expect(mermaidNode?.properties?.dataMermaidDiagram).toBe("");
    expect(mermaidNode?.properties?.dataMermaidSource).toBe(
      "graph TD\n  A --> B",
    );

    const fallbackPre = mermaidNode?.children[0] as HastElementNode;
    expect(fallbackPre.tagName).toBe("pre");
    expect(fallbackPre.properties?.className).toEqual(["mermaid-fallback"]);
    expect(fallbackPre.properties?.dataPagefindIgnore).toBe("");
  });
});
