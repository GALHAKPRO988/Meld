import { t } from "@/lib/i18n";
import { GlassColorPicker } from "@/components/GlassColorPicker";
import { useKeyboardInset } from "@/hooks/use-keyboard-inset";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import {
  Baseline,
  Bell,
  Bold,
  CircleCheckBig,
  Code,
  Heading,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
  MessageSquareWarning,
  Minus,
  PaintBucket,
  Quote,
  Redo2,
  Search,
  Sigma,
  SquareChevronRight,
  SquareCode,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useReducer, useState, type ReactNode } from "react";
import { CALLOUT_TYPES, TEXT_GRADIENTS } from "./custom-nodes";
import { CODE_LANGUAGES } from "./extensions";
const PALETTE = [
  {
    label: t("Default"),
    value: null,
  },
  {
    label: "Coral",
    value: "oklch(0.72 0.15 40)",
  },
  {
    label: t("Amber"),
    value: "oklch(0.8 0.14 75)",
  },
  {
    label: t("Green"),
    value: "oklch(0.72 0.14 155)",
  },
  {
    label: t("Blue"),
    value: "oklch(0.7 0.11 240)",
  },
  {
    label: t("Violet"),
    value: "oklch(0.68 0.15 300)",
  },
  {
    label: t("Pink"),
    value: "oklch(0.7 0.16 350)",
  },
  {
    label: t("Gray"),
    value: "oklch(0.65 0.01 150)",
  },
];
const BG_PALETTE = [
  {
    label: t("None"),
    value: null,
  },
  {
    label: "Coral",
    value: "oklch(0.72 0.15 40 / 0.3)",
  },
  {
    label: t("Amber"),
    value: "oklch(0.8 0.14 75 / 0.3)",
  },
  {
    label: t("Green"),
    value: "oklch(0.72 0.14 155 / 0.3)",
  },
  {
    label: t("Blue"),
    value: "oklch(0.7 0.11 240 / 0.3)",
  },
  {
    label: t("Violet"),
    value: "oklch(0.68 0.15 300 / 0.3)",
  },
  {
    label: t("Gray"),
    value: "oklch(0.65 0.01 150 / 0.3)",
  },
];
type Panel =
  null | "color" | "bg" | "highlight" | "heading" | "table" | "link" | "callout" | "code";
function Btn({
  onClick,
  active,
  label,
  children,
  disabled,
}: {
  onClick: () => void;
  active?: boolean;
  label: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      whileTap={{
        scale: 0.88,
      }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid h-9 min-w-9 shrink-0 place-items-center rounded-xl px-1.5 text-foreground transition-colors disabled:opacity-35",
        active ? "bg-accent text-coral" : "hover:bg-muted",
      )}
    >
      {children}
    </motion.button>
  );
}
const Sep = () => <span className="mx-1 h-5 w-px shrink-0 bg-border" />;
export function EditorToolbar({
  editor,
  visible,
  onFind,
  onMath,
  onImage,
  onReminder,
  onTask,
}: any) {
  const [, force] = useReducer((x) => x + 1, 0);
  const [panel, setPanel] = useState<any>(null);
  const [href, setHref] = useState("");
  const inset = useKeyboardInset();
  useEffect(() => {
    editor.on("transaction", force);
    return () => {
      editor.off("transaction", force);
    };
  }, [editor]);
  useEffect(() => {
    if (!visible) setPanel(null);
  }, [visible]);
  const c = () => editor.chain().focus();
  const is = (name: string, attrs?: object) => editor.isActive(name, attrs);
  const toggle = (p) => setPanel((cur) => (cur === p ? null : p));
  const listType = is("taskItem") ? "taskItem" : "listItem";
  const inTable = is("table");
  const isColorPanel = panel === "color" || panel === "bg" || panel === "highlight";
  const activeColor =
    panel === "color"
      ? editor.getAttributes("textStyle")["color"]
      : panel === "bg"
        ? editor.getAttributes("textStyle")["backgroundColor"]
        : editor.getAttributes("highlight")["color"];
  const pickerColor =
    typeof activeColor === "string" && /^#[\da-f]{6}$/i.test(activeColor) ? activeColor : "#ff7058";
  const applyPickedColor = (color) => {
    if (panel === "color") c().unsetMark("textGradient").setColor(color).run();
    else if (panel === "bg") c().setBackgroundColor(color).run();
    else if (panel === "highlight")
      c()
        .setHighlight({
          color,
        })
        .run();
  };
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{
            y: 40,
            opacity: 0,
            scale: 0.96,
          }}
          animate={{
            y: 0,
            opacity: 1,
            scale: 1,
          }}
          exit={{
            y: 40,
            opacity: 0,
            scale: 0.96,
          }}
          transition={{
            type: "spring" as const,
            stiffness: 420,
            damping: 32,
          }}
          style={{
            bottom: `calc(env(safe-area-inset-bottom, 0px) + ${inset}px + 8px)`,
          }}
          className="fixed bottom-0 left-0 right-0 z-40 mx-auto w-full max-w-[430px] px-2 lg:max-w-[1280px] lg:left-[var(--sidebar-w)]"
          onMouseDown={(e) => {
            if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
          }}
        >
          <div className="glass glass-solid glass-refract overflow-hidden rounded-[22px] [mask-image:linear-gradient(to_right,black_calc(100%-36px),transparent_100%)] lg:[mask-image:none]">
            <div className="relative z-10">
              <AnimatePresence initial={false}>
                {panel && (
                  <motion.div
                    key={panel}
                    initial={{
                      height: 0,
                      opacity: 0,
                    }}
                    animate={{
                      height: "auto",
                      opacity: 1,
                    }}
                    exit={{
                      height: 0,
                      opacity: 0,
                    }}
                    className="overflow-hidden border-b border-border"
                  >
                    <div
                      className={cn(
                        "no-scrollbar flex gap-1 p-1.5",
                        isColorPanel
                          ? "max-h-72 flex-col overflow-y-auto"
                          : "items-center overflow-x-auto",
                      )}
                    >
                      {panel === "heading" && (
                        <>
                          <Btn
                            label={t("Paragraph")}
                            active={is("paragraph")}
                            onClick={() => c().setParagraph().run()}
                          >
                            <span className="text-sm">Aa</span>
                          </Btn>
                          {[1, 2, 3, 4, 5, 6].map((l) => (
                            <Btn
                              key={l}
                              label={t("Heading {0}", l)}
                              active={is("heading", {
                                level: l,
                              })}
                              onClick={() =>
                                c()
                                  .toggleHeading({
                                    level: l,
                                  })
                                  .run()
                              }
                            >
                              <span className="text-sm font-semibold">H{l}</span>
                            </Btn>
                          ))}
                        </>
                      )}
                      {(panel === "color" || panel === "bg" || panel === "highlight") && (
                        <>
                          <div className="flex flex-wrap items-center gap-1">
                            {(panel === "color" ? PALETTE : BG_PALETTE).map((col) => (
                              <button
                                key={col.label}
                                type="button"
                                aria-label={col.label}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  if (panel === "color") {
                                    const plain = c().unsetMark("textGradient");
                                    if (col.value) plain.setColor(col.value).run();
                                    else plain.unsetColor().run();
                                  } else if (panel === "bg") {
                                    if (col.value) c().setBackgroundColor(col.value).run();
                                    else c().unsetBackgroundColor().run();
                                  } else if (col.value)
                                    c()
                                      .setHighlight({
                                        color: col.value,
                                      })
                                      .run();
                                  else c().unsetHighlight().run();
                                  setPanel(null);
                                }}
                                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                              >
                                <span
                                  className="h-6 w-6 rounded-lg border border-border"
                                  style={{
                                    background: col.value ?? "transparent",
                                  }}
                                >
                                  {!col.value && (
                                    <X className="m-auto mt-[3px] h-4 w-4 text-muted-foreground" />
                                  )}
                                </span>
                              </button>
                            ))}
                          </div>
                          {panel === "color" && (
                            <div
                              role="group"
                              aria-label={t("Gradients")}
                              className="flex flex-wrap items-center gap-1"
                            >
                              {TEXT_GRADIENTS.map(({ id, label }) => (
                                <button
                                  key={id}
                                  type="button"
                                  aria-label={t("Gradient: {0}", label)}
                                  title={label}
                                  aria-pressed={is("textGradient", { id })}
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    c().setMark("textGradient", { id }).run();
                                    setPanel(null);
                                  }}
                                  className="grid h-9 w-12 shrink-0 place-items-center rounded-xl"
                                >
                                  <span
                                    data-gradient={id}
                                    className={cn(
                                      "h-6 w-10 rounded-lg border border-border bg-[image:var(--text-gradient)]",
                                      is("textGradient", { id }) && "ring-2 ring-ring",
                                    )}
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                          <GlassColorPicker
                            value={pickerColor}
                            onChange={applyPickedColor}
                            className="w-full px-1 pb-1"
                          />
                        </>
                      )}
                      {panel === "table" && (
                        <>
                          {!inTable && (
                            <Btn
                              label={t("Insert table")}
                              onClick={() =>
                                c()
                                  .insertTable({
                                    rows: 3,
                                    cols: 3,
                                    withHeaderRow: true,
                                  })
                                  .run()
                              }
                            >
                              <span className="px-1 text-xs font-medium">{t("Insert 3×3")}</span>
                            </Btn>
                          )}
                          {inTable && (
                            <>
                              {[
                                ["+ Fila", () => c().addRowAfter().run()],
                                ["− Fila", () => c().deleteRow().run()],
                                ["+ Col", () => c().addColumnAfter().run()],
                                ["− Col", () => c().deleteColumn().run()],
                                [t("Header"), () => c().toggleHeaderRow().run()],
                                [t("Merge cells"), () => c().mergeCells().run()],
                                [t("Split"), () => c().splitCell().run()],
                                [t("Delete table"), () => c().deleteTable().run()],
                              ].map(([l, fn]) => (
                                // @ts-expect-error types lost in the 1.5.0 recovery
                                <Btn key={l} label={l} onClick={fn}>
                                  <span className="whitespace-nowrap px-1 text-xs font-medium">
                                    {/* @ts-expect-error types lost in the 1.5.0 recovery */}
                                    {l}
                                  </span>
                                </Btn>
                              ))}
                            </>
                          )}
                        </>
                      )}
                      {panel === "callout" && (
                        <>
                          {CALLOUT_TYPES.map((t) => (
                            <Btn
                              key={t.value}
                              label={t.label}
                              active={is("callout", {
                                type: t.value,
                              })}
                              onClick={() =>
                                is("callout")
                                  ? c().setCalloutType(t.value).run()
                                  : c().setCallout(t.value).run()
                              }
                            >
                              <span className="whitespace-nowrap px-1 text-xs font-medium">
                                {t.icon} {t.label}
                              </span>
                            </Btn>
                          ))}
                          {is("callout") && (
                            <Btn
                              label={t("Remove callout")}
                              onClick={() => c().unsetCallout().run()}
                            >
                              <span className="whitespace-nowrap px-1 text-xs font-medium">
                                {t("Remove")}
                              </span>
                            </Btn>
                          )}
                        </>
                      )}
                      {panel === "code" &&
                        CODE_LANGUAGES.map((l) => (
                          <Btn
                            key={l.value}
                            label={l.label}
                            active={
                              (editor.getAttributes("codeBlock")["language"] ?? "auto") === l.value
                            }
                            onClick={() =>
                              c()
                                .updateAttributes("codeBlock", {
                                  language: l.value === "auto" ? null : l.value,
                                })
                                .run()
                            }
                          >
                            <span className="whitespace-nowrap px-1 text-xs font-medium">
                              {l.label}
                            </span>
                          </Btn>
                        ))}
                      {panel === "link" && (
                        <form
                          className="flex w-full items-center gap-1.5"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const url = href.trim();
                            if (url)
                              c()
                                .extendMarkRange("link")
                                .setLink({
                                  href: /^https?:|^mailto:/.test(url) ? url : `https://${url}`,
                                })
                                .run();
                            else c().unsetLink().run();
                            setPanel(null);
                          }}
                        >
                          <input
                            autoFocus
                            value={href}
                            onChange={(e) => setHref(e.target.value)}
                            placeholder="https://…"
                            className="h-9 min-w-0 flex-1 rounded-xl bg-muted px-3 text-sm outline-none"
                          />
                          <button
                            type="submit"
                            className="h-9 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground"
                          >
                            OK
                          </button>
                        </form>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto p-1.5">
                <Btn
                  label={t("Undo")}
                  disabled={!editor.can().undo()}
                  onClick={() => c().undo().run()}
                >
                  <Undo2 className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Redo")}
                  disabled={!editor.can().redo()}
                  onClick={() => c().redo().run()}
                >
                  <Redo2 className="h-[18px] w-[18px]" />
                </Btn>
                <Sep />
                <Btn label={t("Bold")} active={is("bold")} onClick={() => c().toggleBold().run()}>
                  <Bold className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Italic")}
                  active={is("italic")}
                  onClick={() => c().toggleItalic().run()}
                >
                  <Italic className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Underline")}
                  active={is("underline")}
                  onClick={() => c().toggleUnderline().run()}
                >
                  <Underline className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Strikethrough")}
                  active={is("strike")}
                  onClick={() => c().toggleStrike().run()}
                >
                  <Strikethrough className="h-[18px] w-[18px]" />
                </Btn>
                <Btn label={t("Code")} active={is("code")} onClick={() => c().toggleCode().run()}>
                  <Code className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Highlight")}
                  active={is("highlight") || panel === "highlight"}
                  onClick={() => toggle("highlight")}
                >
                  <Highlighter className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Text color")}
                  active={panel === "color"}
                  onClick={() => toggle("color")}
                >
                  <Baseline className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Background color")}
                  active={panel === "bg"}
                  onClick={() => toggle("bg")}
                >
                  <PaintBucket className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Superscript")}
                  active={is("superscript")}
                  onClick={() => c().toggleSuperscript().run()}
                >
                  <Superscript className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Subscript")}
                  active={is("subscript")}
                  onClick={() => c().toggleSubscript().run()}
                >
                  <Subscript className="h-[18px] w-[18px]" />
                </Btn>
                <Sep />
                <Btn
                  label={t("Headings")}
                  active={is("heading") || panel === "heading"}
                  onClick={() => toggle("heading")}
                >
                  <Heading className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Align left")}
                  active={editor.isActive({
                    textAlign: "left",
                  })}
                  onClick={() => c().setTextAlign("left").run()}
                >
                  <TextAlignStart className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Center")}
                  active={editor.isActive({
                    textAlign: "center",
                  })}
                  onClick={() => c().setTextAlign("center").run()}
                >
                  <TextAlignCenter className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Align right")}
                  active={editor.isActive({
                    textAlign: "right",
                  })}
                  onClick={() => c().setTextAlign("right").run()}
                >
                  <TextAlignEnd className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Justify")}
                  active={editor.isActive({
                    textAlign: "justify",
                  })}
                  onClick={() => c().setTextAlign("justify").run()}
                >
                  <TextAlignJustify className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("List")}
                  active={is("bulletList")}
                  onClick={() => c().toggleBulletList().run()}
                >
                  <List className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Numbered list")}
                  active={is("orderedList")}
                  onClick={() => c().toggleOrderedList().run()}
                >
                  <ListOrdered className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Task list")}
                  active={is("taskList")}
                  onClick={() => c().toggleTaskList().run()}
                >
                  <ListChecks className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Indent")}
                  disabled={!editor.can().sinkListItem(listType)}
                  onClick={() => c().sinkListItem(listType).run()}
                >
                  <ListIndentIncrease className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Outdent")}
                  disabled={!editor.can().liftListItem(listType)}
                  onClick={() => c().liftListItem(listType).run()}
                >
                  <ListIndentDecrease className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Quote")}
                  active={is("blockquote")}
                  onClick={() => c().toggleBlockquote().run()}
                >
                  <Quote className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Code block")}
                  active={is("codeBlock")}
                  onClick={() => c().toggleCodeBlock().run()}
                >
                  <SquareCode className="h-[18px] w-[18px]" />
                </Btn>
                {is("codeBlock") && (
                  <Btn
                    label={t("Language")}
                    active={panel === "code"}
                    onClick={() => toggle("code")}
                  >
                    <span className="whitespace-nowrap px-1 text-xs font-medium">
                      {CODE_LANGUAGES.find(
                        (l) =>
                          l.value === (editor.getAttributes("codeBlock")["language"] ?? "auto"),
                      )?.label ?? t("Language")}
                    </span>
                  </Btn>
                )}
                <Btn label={t("Horizontal line")} onClick={() => c().setHorizontalRule().run()}>
                  <Minus className="h-[18px] w-[18px]" />
                </Btn>
                <Sep />
                <Btn
                  label={t("Table")}
                  active={inTable || panel === "table"}
                  onClick={() => toggle("table")}
                >
                  <Table className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Link")}
                  active={is("link") || panel === "link"}
                  onClick={() => {
                    setHref(editor.getAttributes("link")["href"] ?? "");
                    toggle("link");
                  }}
                >
                  <Link2 className="h-[18px] w-[18px]" />
                </Btn>
                <Btn label={t("Task")} onClick={onTask}>
                  <CircleCheckBig className="h-[18px] w-[18px]" />
                </Btn>
                <Btn label={t("Image")} onClick={onImage}>
                  <ImagePlus className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Warning")}
                  active={is("callout") || panel === "callout"}
                  onClick={() => toggle("callout")}
                >
                  <MessageSquareWarning className="h-[18px] w-[18px]" />
                </Btn>
                <Btn
                  label={t("Toggle")}
                  active={is("details")}
                  onClick={() =>
                    is("details") ? c().unsetDetails().run() : c().setDetails().run()
                  }
                >
                  <SquareChevronRight className="h-[18px] w-[18px]" />
                </Btn>
                <Btn label={t("Formula")} onClick={() => onMath("inline")}>
                  <Sigma className="h-[18px] w-[18px]" />
                </Btn>
                <Btn label={t("Block formula")} onClick={() => onMath("block")}>
                  <span className="text-xs font-semibold">∑▭</span>
                </Btn>
                <Sep />
                <Btn label={t("Find and replace")} onClick={onFind}>
                  <Search className="h-[18px] w-[18px]" />
                </Btn>
                {onReminder && (
                  <Btn label={t("Reminder")} onClick={onReminder}>
                    <Bell className="h-[18px] w-[18px]" />
                  </Btn>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
