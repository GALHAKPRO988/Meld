import { t } from "@/lib/i18n";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Mathematics } from "@tiptap/extension-mathematics";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { BackgroundColor, Color, TextStyle } from "@tiptap/extension-text-style";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import type { Node as PMNode } from "@tiptap/pm/model";
import { ReactMarkViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import "katex/dist/katex.min.css";
import { common, createLowlight } from "lowlight";
import { Callout, SearchHighlight, TextGradient } from "./custom-nodes";
import { InternalLinkMarkView } from "./InternalLinkMarkView";
import { TaskBlock, type TaskBlockOptions } from "./task-block";
export const lowlight = createLowlight(common);
export const CODE_LANGUAGES = [
  {
    value: "auto",
    label: t("Automatic"),
  },
  {
    value: "plaintext",
    label: t("Text"),
  },
  {
    value: "javascript",
    label: "JavaScript",
  },
  {
    value: "typescript",
    label: "TypeScript",
  },
  {
    value: "python",
    label: "Python",
  },
  {
    value: "json",
    label: "JSON",
  },
  {
    value: "xml",
    label: "HTML/XML",
  },
  {
    value: "css",
    label: "CSS",
  },
  {
    value: "bash",
    label: "Bash",
  },
  {
    value: "sql",
    label: "SQL",
  },
  {
    value: "markdown",
    label: "Markdown",
  },
  {
    value: "java",
    label: "Java",
  },
  {
    value: "go",
    label: "Go",
  },
  {
    value: "rust",
    label: "Rust",
  },
  {
    value: "cpp",
    label: "C++",
  },
  {
    value: "csharp",
    label: "C#",
  },
  {
    value: "php",
    label: "PHP",
  },
  {
    value: "ruby",
    label: "Ruby",
  },
  {
    value: "swift",
    label: "Swift",
  },
  {
    value: "kotlin",
    label: "Kotlin",
  },
  {
    value: "yaml",
    label: "YAML",
  },
];
const LinkWithPagePreview = Link.extend({
  addMarkView() {
    return ReactMarkViewRenderer(InternalLinkMarkView);
  },
});

/** Image that keeps a reference to its locally stored blob. */
const LocalImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      attachment: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-attachment"),
        renderHTML: (attrs) =>
          attrs["attachment"]
            ? {
                "data-attachment": attrs["attachment"],
              }
            : {},
      },
    };
  },
});
export interface EditorHooks {
  onMathClick?: (kind: "inline" | "block", node: PMNode, pos: number) => void;
  task?: TaskBlockOptions;
}
export function editorExtensions(placeholder: string, hooks: EditorHooks = {}) {
  return [
    StarterKit.configure({
      heading: {
        levels: [1, 2, 3, 4, 5, 6],
      },
      codeBlock: false,
      link: false,
    }),
    LinkWithPagePreview.configure({
      openOnClick: false,
      autolink: true,
      HTMLAttributes: {
        rel: "noopener noreferrer",
      },
    }),
    CodeBlockLowlight.configure({
      lowlight,
      defaultLanguage: null,
    }),
    TextAlign.configure({
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
    }),
    Highlight.configure({
      multicolor: true,
    }),
    TextStyle,
    Color,
    BackgroundColor,
    TextGradient,
    Subscript,
    Superscript,
    TableKit.configure({
      table: {
        resizable: false,
      },
    }),
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
    LocalImage.configure({
      inline: false,
      allowBase64: true,
    }),
    Details.configure({
      persist: true,
      HTMLAttributes: {
        class: "toggle",
      },
    }),
    DetailsSummary,
    DetailsContent,
    Mathematics.configure({
      katexOptions: {
        throwOnError: false,
      },
      inlineOptions: {
        onClick: (node, pos) => hooks.onMathClick?.("inline", node, pos),
      },
      blockOptions: {
        onClick: (node, pos) => hooks.onMathClick?.("block", node, pos),
      },
    }),
    Callout,
    TaskBlock.configure(hooks.task),
    SearchHighlight,
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "detailsSummary" ? t("Toggle title") : placeholder,
      includeChildren: true,
    }),
    CharacterCount,
  ];
}
/** Height covered by the on-screen keyboard (iOS doesn't resize the layout viewport). */
