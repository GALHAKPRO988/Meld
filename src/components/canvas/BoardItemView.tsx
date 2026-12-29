import { strokePath } from "@/lib/boards";
import { useAttachmentUrl } from "@/lib/attachments";
import type { BoardItem } from "@/lib/db";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { memo, useId } from "react";

interface Props {
  item: BoardItem;
  selected?: boolean;
  editing?: boolean;
  onText?: (id: string, text: string) => void;
  onEditEnd?: () => void;
}

function BoardImage({ src }: { src: string | undefined }) {
  const url = useAttachmentUrl(src);
  return url ? (
    <img src={url} alt="" draggable={false} className="h-full w-full rounded-lg object-fill" />
  ) : (
    <div className="h-full w-full animate-pulse rounded-lg bg-muted" />
  );
}

function Shape({ item }: { item: BoardItem }) {
  const arrowId = useId();
  const line = {
    stroke: item.color,
    strokeWidth: item.size,
    fill: "none",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    // Only the line can be touched, not the empty space inside.
    pointerEvents: "stroke" as const,
  };
  const w = Math.abs(item.w);
  const h = Math.abs(item.h);
  return (
    <svg
      width={Math.max(w, 1)}
      height={Math.max(h, 1)}
      className="pointer-events-none overflow-visible"
      aria-hidden
    >
      {item.type === "stroke" && <path d={strokePath(item.points ?? [])} {...line} />}
      {item.type === "rect" && <rect width={w} height={h} rx={10} {...line} />}
      {item.type === "ellipse" && <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...line} />}
      {item.type === "arrow" && (
        <>
          <marker
            id={arrowId}
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="4"
            markerHeight="4"
            orient="auto"
          >
            <path
              d="M1 1L8 5L1 9"
              fill="none"
              stroke={item.color}
              strokeWidth="2"
              strokeLinecap="round"
            />
          </marker>
          <line x2={item.w} y2={item.h} markerEnd={`url(#${arrowId})`} {...line} />
        </>
      )}
    </svg>
  );
}

/** One thing on a board. The board itself moves and scales the layer that holds them all. */
export const BoardItemView = memo(function BoardItemView({
  item,
  selected,
  editing,
  onText,
  onEditEnd,
}: Props) {
  const isText = item.type === "note" || item.type === "text";
  const isShape = !isText && item.type !== "image";
  const textClass = cn(
    "h-full w-full resize-none whitespace-pre-wrap break-words bg-transparent outline-none",
    item.type === "note" ? "p-3 leading-snug" : "font-medium leading-tight",
  );
  return (
    <div
      data-item={item.id}
      className={cn(
        "absolute",
        isShape && "pointer-events-none",
        item.type === "note" && "rounded-md shadow-lg shadow-black/20",
      )}
      style={{
        left: item.x,
        top: item.y,
        width: Math.max(Math.abs(item.w), 1),
        height: Math.max(Math.abs(item.h), 1),
        ...(item.type === "note" ? { background: item.color, color: "#1c1c1c" } : {}),
        ...(item.type === "text" ? { color: item.color } : {}),
        ...(isText ? { fontSize: item.size } : {}),
      }}
    >
      {isShape && <Shape item={item} />}
      {item.type === "image" && <BoardImage src={item.src} />}
      {isText &&
        (editing ? (
          <textarea
            autoFocus
            value={item.text ?? ""}
            onChange={(event) => onText?.(item.id, event.target.value)}
            onBlur={onEditEnd}
            onKeyDown={(event) => event.key === "Escape" && event.currentTarget.blur()}
            aria-label={item.type === "note" ? t("Post-it text") : t("Text")}
            className={cn(textClass, "no-scrollbar select-text")}
          />
        ) : (
          <div className={cn(textClass, "overflow-hidden", !item.text && "opacity-50")}>
            {item.text || (onText ? t("Double-click to write") : "")}
          </div>
        ))}
      {selected && (
        <div
          className="pointer-events-none absolute rounded-md outline outline-2 outline-offset-4 outline-primary"
          style={{
            left: Math.min(0, item.w),
            top: Math.min(0, item.h),
            width: Math.max(Math.abs(item.w), 1),
            height: Math.max(Math.abs(item.h), 1),
          }}
        />
      )}
    </div>
  );
});
