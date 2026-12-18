import { describe, expect, it } from "vitest";
import { sanitizeRssHtml, sortPostsForRss } from "../../src/lib/rss";

describe("RSS HTML sanitization and sorting", () => {
  it("strips code-block UI chrome, callout icons, scripts, and simplifies Shiki spans while absolutizing relative URLs", () => {
    const rawHtml = `
      <div class="code-block" data-code-block>
        <div class="code-block-header">
          <span class="code-block-lang">TypeScript</span>
          <button class="code-copy-button">复制</button>
        </div>
        <pre class="astro-code"><code><span style="color:red">const</span> x = 1;</code></pre>
      </div>
      <aside class="callout callout-tip">
        <div class="callout-title">
          <span class="callout-icon"><svg><path d="M0 0"/></svg></span>
          <span class="callout-label">技巧</span>
        </div>
        <div class="callout-content"><p>看看 <a href="/archive">归档</a></p></div>
      </aside>
      <p><img src="/_astro/demo.png" alt="示例" /></p>
      <script>alert("xss")</script>
    `;

    const cleaned = sanitizeRssHtml(rawHtml, "https://tuzuku.me");

    expect(cleaned).not.toContain("code-block-header");
    expect(cleaned).not.toContain("code-copy-button");
    expect(cleaned).not.toContain("callout-icon");
    expect(cleaned).not.toContain("<script");
    expect(cleaned).not.toContain("style=");
    expect(cleaned).toContain("<pre><code>const x = 1;</code></pre>");
    expect(cleaned).toContain('href="https://tuzuku.me/archive"');
    expect(cleaned).toContain('src="https://tuzuku.me/_astro/demo.png"');
  });

  it("extracts raw TeX source from KaTeX display and inline math blocks", () => {
    const katexHtml = `
      <p>行内公式 <span class="katex"><math><semantics><annotation encoding="application/x-tex">e^{i\\pi} + 1 = 0</annotation></semantics></math></span></p>
      <span class="katex-display"><span class="katex"><math><semantics><annotation encoding="application/x-tex">E = mc^2</annotation></semantics></math></span></span>
    `;

    const cleaned = sanitizeRssHtml(katexHtml, "https://tuzuku.me");

    expect(cleaned).toContain("<code>e^{i\\pi} + 1 = 0</code>");
    expect(cleaned).toContain(
      '<pre class="math-block"><code>E = mc^2</code></pre>',
    );
    expect(cleaned).not.toContain("<math");
  });

  it("sorts RSS items strictly reverse-chronologically regardless of pinned flag", () => {
    const posts = [
      {
        id: "old-pinned",
        data: {
          pubDate: new Date("2024-01-01T00:00:00Z"),
          draft: false,
          pinned: true,
        },
      },
      {
        id: "newest",
        data: {
          pubDate: new Date("2026-06-01T00:00:00Z"),
          draft: false,
          pinned: false,
        },
      },
      {
        id: "middle",
        data: {
          pubDate: new Date("2025-05-01T00:00:00Z"),
          draft: false,
          pinned: false,
        },
      },
    ];

    expect(sortPostsForRss(posts).map((post) => post.id)).toEqual([
      "newest",
      "middle",
      "old-pinned",
    ]);
  });
});
