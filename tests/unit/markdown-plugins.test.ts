import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { describe, expect, it } from "vitest";
import {
  rehypeCallouts,
  rehypeCodeBlocks,
  rehypeMermaid,
} from "../../src/lib/markdown-plugins";

async function renderWithCallouts(markdown: string): Promise<string> {
  const processor = await createMarkdownProcessor({
    rehypePlugins: [rehypeCallouts],
  });
  const result = await processor.render(markdown);
  return result.code;
}

describe("rehypeCallouts", () => {
  it("transforms all 5 GitHub/Obsidian callout types into semantic <aside> elements", async () => {
    const markdown = [
      "> [!NOTE]",
      "> 这是一条补充说明。",
      "",
      "> [!TIP]",
      "> 这是一条实用技巧。",
      "",
      "> [!IMPORTANT]",
      "> 这是一条重要提醒。",
      "",
      "> [!WARNING]",
      "> 这是一条警告信息。",
      "",
      "> [!CAUTION]",
      "> 这是一条高危注意事项。",
    ].join("\n");

    const html = await renderWithCallouts(markdown);

    for (const [type, expectedText] of [
      ["note", "这是一条补充说明。"],
      ["tip", "这是一条实用技巧。"],
      ["important", "这是一条重要提醒。"],
      ["warning", "这是一条警告信息。"],
      ["caution", "这是一条高危注意事项。"],
    ] as const) {
      const asidePattern = new RegExp(
        `<aside\\b[^>]*data-callout="${type}"[^>]*>[\\s\\S]*?${expectedText}[\\s\\S]*?<\\/aside>`,
      );
      expect(html).toMatch(asidePattern);
    }

    expect(html).not.toContain("[!NOTE]");
    expect(html).not.toContain("[!TIP]");
    expect(html).not.toContain("[!IMPORTANT]");
    expect(html).not.toContain("[!WARNING]");
    expect(html).not.toContain("[!CAUTION]");
    expect(html).not.toMatch(/<blockquote[\s>]/);
  });

  it("supports case-insensitive markers, optional custom titles, and multi-paragraph inline formatting", async () => {
    const markdown = [
      "> [!tip] 快捷键技巧",
      "> 支持 **加粗** 与 `行内代码`。",
      ">",
      "> 第二段正文也会完整保留。",
    ].join("\n");

    const html = await renderWithCallouts(markdown);

    expect(html).toMatch(/<aside\b[^>]*data-callout="tip"/);
    expect(html).toContain("快捷键技巧");
    expect(html).toContain("<strong>加粗</strong>");
    expect(html).toContain("<code>行内代码</code>");
    expect(html).toContain("第二段正文也会完整保留。");
  });

  it("leaves regular blockquotes completely untouched", async () => {
    const markdown = "> 普通的引用段落不应被改写为提示框。";
    const html = await renderWithCallouts(markdown);

    expect(html).toMatch(/<blockquote[\s>]/);
    expect(html).toContain("普通的引用段落不应被改写为提示框。");
    expect(html).not.toMatch(/data-callout=/);
  });
});

describe("rehypeMermaid", () => {
  async function renderWithMermaid(markdown: string): Promise<string> {
    const processor = await createMarkdownProcessor({
      syntaxHighlight: {
        type: "shiki",
        excludeLangs: ["math", "mermaid"],
      },
      rehypePlugins: [rehypeMermaid],
    });
    const result = await processor.render(markdown);
    return result.code;
  }

  it("converts mermaid fenced code blocks into a container preserving raw source in data-mermaid-source without Shiki spans", async () => {
    const markdown = [
      "```mermaid",
      "flowchart LR",
      '  A["Markdown 源码"] --> B["静态 HTML"]',
      "```",
    ].join("\n");

    const html = await renderWithMermaid(markdown);

    expect(html).toMatch(/<div\b[^>]*data-mermaid-diagram[^>]*>/);
    expect(html).toMatch(/data-mermaid-source="[^"]*flowchart LR[^"]*"/);
    expect(html).toContain("Markdown 源码");
    expect(html).not.toContain("astro-code");
  });

  it("does not alter standard code blocks", async () => {
    const markdown = ["```ts", "const count = 42;", "```"].join("\n");
    const html = await renderWithMermaid(markdown);

    expect(html).toContain("astro-code");
    expect(html).not.toContain("data-mermaid-diagram");
    expect(html).not.toContain("data-mermaid-source");
  });
});

describe("rehypeCodeBlocks with Shiki dual themes and KaTeX/Mermaid coexistence", () => {
  async function renderFullPipeline(markdown: string): Promise<string> {
    const processor = await createMarkdownProcessor({
      syntaxHighlight: {
        type: "shiki",
        excludeLangs: ["math", "mermaid"],
      },
      shikiConfig: {
        themes: {
          light: "vitesse-light",
          dark: "vitesse-dark",
        },
        defaultColor: false,
      },
      remarkPlugins: [remarkMath],
      rehypePlugins: [
        rehypeKatex,
        rehypeCallouts,
        rehypeMermaid,
        rehypeCodeBlocks,
      ],
    });
    const result = await processor.render(markdown);
    return result.code;
  }

  it("wraps Shiki dual-theme code blocks with language badge and accessible copy button", async () => {
    const markdown = [
      "```ts",
      "export const greeting: string = 'hello';",
      "```",
      "",
      "```bash",
      "pnpm check && pnpm build",
      "```",
    ].join("\n");

    const html = await renderFullPipeline(markdown);

    expect(html).toContain("--shiki-light:");
    expect(html).toContain("--shiki-dark:");
    expect(html).toContain("--shiki-light-bg:");
    expect(html).toContain("--shiki-dark-bg:");

    expect(html).toMatch(
      /<div\b[^>]*data-code-block[^>]*data-language="ts"[^>]*>[\s\S]*?<span\b[^>]*data-code-lang[^>]*>TypeScript<\/span>[\s\S]*?<button\b[^>]*data-code-copy[^>]*aria-label="复制代码"[^>]*>[\s\S]*?复制[\s\S]*?<\/button>/,
    );
    expect(html).toMatch(
      /<div\b[^>]*data-code-block[^>]*data-language="bash"[^>]*>[\s\S]*?<span\b[^>]*data-code-lang[^>]*>Bash<\/span>/,
    );
  });

  it("keeps Mermaid diagrams and KaTeX math blocks separate from code-block wrappers", async () => {
    const markdown = [
      "行内公式 $E = mc^2$。",
      "",
      "$$",
      "\\int_0^1 x^2 \\, dx = \\frac{1}{3}",
      "$$",
      "",
      "```mermaid",
      "graph TD",
      "  A --> B",
      "```",
    ].join("\n");

    const html = await renderFullPipeline(markdown);

    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
    expect(html).toMatch(/<div\b[^>]*data-mermaid-diagram[^>]*>/);
    expect(html).not.toContain("data-code-block");
    expect(html).not.toContain("data-code-copy");
  });
});
