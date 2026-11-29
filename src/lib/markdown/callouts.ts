import type { RehypePlugin } from "@astrojs/markdown-remark";
import {
  createIconSvg,
  type HastChildNode,
  type HastElementNode,
  type HastParentNode,
  isElement,
  isText,
  visitParent,
} from "./hast-utils";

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
