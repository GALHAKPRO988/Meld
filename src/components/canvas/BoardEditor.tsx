import { BoardItemView } from "@/components/canvas/BoardItemView";
import { GlassButton } from "@/components/glass/Glass";
import { saveAttachment } from "@/lib/attachments";
import { boardBounds, resizeItem, strokeItem } from "@/lib/boards";
import { db, uid, type Board, type BoardItem } from "@/lib/db";
import { t } from "@/lib/i18n";
import { useUi } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  BringToFront,
  Check,
  Circle,
  Eraser,
  Hand,
  ImagePlus,
  LoaderCircle,
  Maximize,
  MousePointer2,
  Pencil,
  Redo2,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { toast } from "sonner";

type Tool = "select" | "hand" | "pen" | "eraser" | "note" | "text" | "rect" | "ellipse" | "arrow";
type Point = { x: number; y: number };
type Gesture =
  | { type: "pan"; last: Point }
  | { type: "pinch"; distance: number; center: Point }
  | { type: "pen"; points: number[] }
  | { type: "shape"; start: Point }
  | { type: "erase"; before: BoardItem[] }
  | { type: "move" | "resize"; start: Point; item: BoardItem; before: BoardItem[] };

const INK = "var(--foreground)";
const NOTE = "#f7d774";
const COLORS = [INK, "#ff7a59", NOTE, "#8ccf8f", "#6cc3e8", "#a99bf5", "#f29ac2"];
const SIZES = [
  { pen: 3, text: 16, label: t("Small") },
  { pen: 6, text: 24, label: t("Medium") },
  { pen: 14, text: 40, label: t("Large") },
];
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 4;
const HISTORY_LIMIT = 100;

const TOOLS: { id: Tool; label: string; icon: ReactNode }[] = [
  { id: "select", label: t("Select and move"), icon: <MousePointer2 /> },
  { id: "hand", label: t("Move around the board"), icon: <Hand /> },
  { id: "pen", label: t("Draw"), icon: <Pencil /> },
  { id: "eraser", label: t("Eraser"), icon: <Eraser /> },
  { id: "note", label: t("Post-it"), icon: <StickyNote /> },
  { id: "text", label: t("Text"), icon: <Type /> },
  { id: "rect", label: t("Rectangle"), icon: <Square /> },
  { id: "ellipse", label: t("Circle"), icon: <Circle /> },
  { id: "arrow", label: t("Arrow"), icon: <ArrowUpRight /> },
];

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches("input, textarea, [contenteditable=true]");

const itemIdAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-item]")?.dataset["item"];

export function BoardEditor({ board }: { board: Board }) {
  const navigate = useNavigate();
  const setOpenItem = useUi((state) => state.setOpenItem);
  const setChatOpen = useUi((state) => state.setChatOpen);
  const [title, setTitle] = useState(board.title);
  const [items, setItems] = useState(board.items);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(INK);
  const [size, setSize] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<BoardItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [, setHistoryVersion] = useState(0);

  const surface = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const history = useRef<{ past: BoardItem[][]; future: BoardItem[][] }>({ past: [], future: [] });
  // Pointer events arrive faster than renders, so gestures read the latest values from here.
  const itemsRef = useRef(items);
  const viewRef = useRef(view);
  viewRef.current = view;

  // --- Saving -------------------------------------------------------------------------------
  const pending = useRef<Partial<Board>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const changes = pending.current;
    if (!Object.keys(changes).length) return;
    pending.current = {};
    try {
      await db.boards.update(board.id, { ...changes, updatedAt: Date.now() });
      if (!Object.keys(pending.current).length) setSaving(false);
    } catch (error) {
      pending.current = { ...changes, ...pending.current };
      console.error("Could not save the board:", error);
      toast.error(t("Could not save the board."));
    }
  }, [board.id]);
  const schedule = useCallback(
    (changes: Partial<Board>) => {
      Object.assign(pending.current, changes);
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 500);
    },
    [flush],
  );
  useEffect(() => {
    const onHide = () => document.hidden && void flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      void flush();
    };
  }, [flush]);

  const show = useCallback((next: BoardItem[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);
  /** Changes the board and saves it. `before` is the state that "Undo" goes back to. */
  const commit = useCallback(
    (next: BoardItem[], before: BoardItem[] | null = itemsRef.current) => {
      if (before) {
        history.current.past = [...history.current.past, before].slice(-HISTORY_LIMIT);
        history.current.future = [];
        setHistoryVersion((version) => version + 1);
      }
      show(next);
      schedule({ items: next });
    },
    [schedule, show],
  );
  const travel = useCallback(
    (from: "past" | "future", to: "past" | "future") => {
      const next = history.current[from].pop();
      if (!next) return;
      history.current[to].push(itemsRef.current);
      setSelectedId(null);
      setEditingId(null);
      setHistoryVersion((version) => version + 1);
      show(next);
      schedule({ items: next });
    },
    [schedule, show],
  );

  // The AI or another device changed the board while it is open.
  useEffect(() => {
    if (Object.keys(pending.current).length || gesture.current) return;
    setTitle(board.title);
    if (JSON.stringify(board.items) !== JSON.stringify(itemsRef.current)) show(board.items);
  }, [board, show]);

  useEffect(() => {
    setOpenItem({ kind: "board", id: board.id, title });
    return () => setOpenItem(null);
  }, [board.id, title, setOpenItem]);

  // --- View ---------------------------------------------------------------------------------
  const toBoard = (clientX: number, clientY: number): Point => {
    const rect = surface.current!.getBoundingClientRect();
    const { x, y, zoom } = viewRef.current;
    return { x: (clientX - rect.left - x) / zoom, y: (clientY - rect.top - y) / zoom };
  };
  const zoomAt = useCallback((clientX: number, clientY: number, factor: number) => {
    const rect = surface.current!.getBoundingClientRect();
    setView((current) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom * factor));
      const scale = zoom / current.zoom;
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      return { zoom, x: px - (px - current.x) * scale, y: py - (py - current.y) * scale };
    });
  }, []);
  const fit = useCallback(() => {
    const rect = surface.current?.getBoundingClientRect();
    const bounds = boardBounds(itemsRef.current);
    if (!rect || !bounds) return setView({ x: 0, y: 0, zoom: 1 });
    const zoom = Math.max(
      MIN_ZOOM,
      Math.min(1, (rect.width - 80) / (bounds.w || 1), (rect.height - 220) / (bounds.h || 1)),
    );
    setView({
      zoom,
      x: rect.width / 2 - (bounds.x + bounds.w / 2) * zoom,
      y: rect.height / 2 - (bounds.y + bounds.h / 2) * zoom,
    });
  }, []);
  useEffect(() => {
    fit();
    // React listens to the wheel passively and could not stop the page from zooming.
    const element = surface.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey)
        zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.0025));
      else
        setView((current) => ({
          ...current,
          x: current.x - (event.shiftKey ? event.deltaY : event.deltaX),
          y: current.y - (event.shiftKey ? 0 : event.deltaY),
        }));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [fit, zoomAt]);

  // --- Adding and removing ------------------------------------------------------------------
  const remove = useCallback(
    (id: string) => {
      setSelectedId(null);
      setEditingId(null);
      commit(itemsRef.current.filter((item) => item.id !== id));
    },
    [commit],
  );
  const addImages = useCallback(
    async (files: File[], at?: Point) => {
      const rect = surface.current!.getBoundingClientRect();
      const center = at ?? toBoard(rect.left + rect.width / 2, rect.top + rect.height / 2);
      const added: BoardItem[] = [];
      try {
        for (const file of files.filter((entry) => entry.type.startsWith("image/"))) {
          const { id, url } = await saveAttachment(file, file.name);
          const image = new Image();
          image.src = url;
          await image.decode();
          const scale = Math.min(1, 360 / Math.max(image.naturalWidth, image.naturalHeight));
          const w = image.naturalWidth * scale;
          const h = image.naturalHeight * scale;
          const offset = added.length * 24;
          added.push({
            id: uid(),
            type: "image",
            x: center.x - w / 2 + offset,
            y: center.y - h / 2 + offset,
            w,
            h,
            color: INK,
            size: 0,
            src: `attachment:${id}`,
          });
        }
      } catch (error) {
        console.error("Could not add the photo:", error);
        toast.error(t("Could not add the photo."));
      }
      if (!added.length) return;
      commit([...itemsRef.current, ...added]);
      setTool("select");
      setSelectedId(added[added.length - 1]!.id);
    },
    [commit],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
        event.preventDefault();
        if (key === "y" || event.shiftKey) travel("future", "past");
        else travel("past", "future");
      } else if ((key === "delete" || key === "backspace") && selectedId) {
        event.preventDefault();
        remove(selectedId);
      } else if (key === "escape") setSelectedId(null);
    };
    const onPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (isTyping(event.target) || !files.length) return;
      event.preventDefault();
      void addImages(files);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, [addImages, remove, selectedId, travel]);

  // --- Pointer ------------------------------------------------------------------------------
  const pinchState = () => {
    const [a, b] = [...pointers.current.values()] as [Point, Point];
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };
  const erase = (event: PointerEvent) => {
    const id = itemIdAt(event.clientX, event.clientY);
    if (id) show(itemsRef.current.filter((item) => item.id !== id));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLTextAreaElement) return;
    (document.activeElement as HTMLElement | null)?.blur();
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    surface.current!.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      // A second finger: what the first one was doing becomes a zoom.
      const current = gesture.current;
      if (current && "before" in current) show(current.before);
      setDraft(null);
      gesture.current = { type: "pinch", ...pinchState() };
      return;
    }
    if (pointers.current.size > 2) return;
    const start = toBoard(event.clientX, event.clientY);
    if (event.button === 1 || tool === "hand") {
      gesture.current = { type: "pan", last: { x: event.clientX, y: event.clientY } };
      return;
    }
    if (event.button !== 0) return;
    if (tool === "select") {
      const handle = (event.target as Element).closest("[data-resize]");
      const id = handle ? selectedId : itemIdAt(event.clientX, event.clientY);
      const item = itemsRef.current.find((entry) => entry.id === id);
      setSelectedId(item?.id ?? null);
      gesture.current = item
        ? { type: handle ? "resize" : "move", start, item, before: itemsRef.current }
        : { type: "pan", last: { x: event.clientX, y: event.clientY } };
    } else if (tool === "eraser") {
      gesture.current = { type: "erase", before: itemsRef.current };
      erase(event);
    } else if (tool === "pen") {
      gesture.current = { type: "pen", points: [start.x, start.y] };
      setDraft(strokeItem([start.x, start.y], color, SIZES[size]!.pen));
    } else if (tool === "note" || tool === "text") {
      const isNote = tool === "note";
      const item: BoardItem = {
        id: uid(),
        type: tool,
        x: isNote ? start.x - 90 : start.x,
        y: isNote ? start.y - 90 : start.y - SIZES[size]!.text / 2,
        w: isNote ? 180 : 260,
        h: isNote ? 180 : SIZES[size]!.text * 2.6,
        color: isNote && color === INK ? NOTE : color,
        size: SIZES[size]!.text,
        text: "",
      };
      commit([...itemsRef.current, item]);
      setSelectedId(item.id);
      setEditingId(item.id);
      setTool("select");
    } else {
      gesture.current = { type: "shape", start };
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const current = gesture.current;
    if (!current) return;
    if (current.type === "pinch") {
      if (pointers.current.size < 2) return;
      const next = pinchState();
      const { distance, center } = current;
      zoomAt(next.center.x, next.center.y, next.distance / distance);
      setView((v) => ({
        ...v,
        x: v.x + next.center.x - center.x,
        y: v.y + next.center.y - center.y,
      }));
      gesture.current = { type: "pinch", ...next };
      return;
    }
    if (current.type === "pan") {
      const { x, y } = current.last;
      setView((v) => ({ ...v, x: v.x + event.clientX - x, y: v.y + event.clientY - y }));
      current.last = { x: event.clientX, y: event.clientY };
      return;
    }
    if (current.type === "erase") return erase(event);
    const point = toBoard(event.clientX, event.clientY);
    if (current.type === "pen") {
      const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const entry of events.length ? events : [event]) {
        const next = toBoard(entry.clientX, entry.clientY);
        const { points } = current;
        const moved = Math.hypot(
          next.x - points[points.length - 2]!,
          next.y - points[points.length - 1]!,
        );
        if (moved * viewRef.current.zoom > 1.5) points.push(next.x, next.y);
      }
      setDraft(strokeItem(current.points, color, SIZES[size]!.pen));
      return;
    }
    if (current.type === "shape") {
      const w = point.x - current.start.x;
      const h = point.y - current.start.y;
      const isArrow = tool === "arrow";
      setDraft({
        id: "draft",
        type: tool as "rect" | "ellipse" | "arrow",
        x: isArrow ? current.start.x : Math.min(current.start.x, point.x),
        y: isArrow ? current.start.y : Math.min(current.start.y, point.y),
        w: isArrow ? w : Math.abs(w),
        h: isArrow ? h : Math.abs(h),
        color,
        size: SIZES[size]!.pen,
      });
      return;
    }
    const { item, start, before } = current;
    const dx = point.x - start.x;
    const dy = point.y - start.y;
    const changed =
      current.type === "move"
        ? { ...item, x: item.x + dx, y: item.y + dy }
        : resizeItem(item, item.w + dx, item.h + dy);
    show(before.map((entry) => (entry.id === item.id ? changed : entry)));
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const current = gesture.current;
    if (!current) return;
    if (current.type === "pinch") {
      // The finger that is left keeps moving the board instead of drawing.
      const [last] = pointers.current.values();
      gesture.current = last ? { type: "pan", last } : null;
      return;
    }
    gesture.current = null;
    if (current.type === "pen" || current.type === "shape") {
      const tooSmall =
        current.type === "shape" && (!draft || Math.abs(draft.w) + Math.abs(draft.h) < 8);
      if (draft && !tooSmall && event.type !== "pointercancel")
        commit([...itemsRef.current, { ...draft, id: uid() }]);
      setDraft(null);
    } else if ("before" in current && itemsRef.current !== current.before) {
      commit(itemsRef.current, current.before);
    }
  };

  const onText = useCallback(
    (id: string, text: string) =>
      commit(
        itemsRef.current.map((item) => (item.id === id ? { ...item, text } : item)),
        null,
      ),
    [commit],
  );
  const onEditEnd = useCallback(() => setEditingId(null), []);

  const selected = items.find((item) => item.id === selectedId);
  const changeSelected = (change: Partial<BoardItem>) =>
    commit(
      itemsRef.current.map((item) => (item.id === selectedId ? { ...item, ...change } : item)),
    );
  const pickColor = (next: string) => {
    setColor(next);
    if (selected && selected.type !== "image")
      changeSelected({ color: selected.type === "note" && next === INK ? NOTE : next });
  };
  const pickSize = (index: number) => {
    setSize(index);
    if (!selected || selected.type === "image") return;
    const isText = selected.type === "note" || selected.type === "text";
    changeSelected({ size: SIZES[index]![isText ? "text" : "pen"] });
  };
  const toolButton =
    "grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35 [&_svg]:h-[18px] [&_svg]:w-[18px]";

  return (
    <div className="board-screen fixed bottom-0 left-0 right-0 z-20 select-none overflow-hidden">
      <div
        ref={surface}
        className={cn(
          "absolute inset-0 touch-none overflow-hidden",
          tool === "select"
            ? "cursor-default"
            : tool === "hand"
              ? "cursor-grab"
              : "cursor-crosshair",
        )}
        style={{
          backgroundImage: "radial-gradient(var(--border) 1.2px, transparent 1.2px)",
          backgroundSize: `${28 * view.zoom}px ${28 * view.zoom}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
        onPointerDown={onPointerDown}
        onMouseDown={(event) => {
          // Otherwise the browser takes the focus away from a text that was just created.
          if (!(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onDoubleClick={(event) => {
          const id = itemIdAt(event.clientX, event.clientY);
          const item = itemsRef.current.find((entry) => entry.id === id);
          if (tool !== "select" || !item || (item.type !== "note" && item.type !== "text")) return;
          history.current.past.push(itemsRef.current);
          history.current.future = [];
          setEditingId(item.id);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void addImages([...event.dataTransfer.files], toBoard(event.clientX, event.clientY));
        }}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
        >
          {items.map((item) => (
            <BoardItemView
              key={item.id}
              item={item}
              selected={item.id === selectedId}
              editing={item.id === editingId}
              onText={onText}
              onEditEnd={onEditEnd}
            />
          ))}
          {draft && <BoardItemView item={draft} />}
          {selected && !editingId && tool === "select" && (
            <span
              data-resize
              className="absolute cursor-nwse-resize rounded-full border-2 border-background bg-primary"
              style={{
                left: selected.x + selected.w,
                top: selected.y + selected.h,
                width: 20 / view.zoom,
                height: 20 / view.zoom,
                transform: "translate(-30%, -30%)",
              }}
            />
          )}
        </div>
        {!items.length && !draft && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center px-10 text-center text-sm text-muted-foreground">
            {t("Draw, write, or drop a photo here.")}
          </p>
        )}
      </div>

      <header className="pt-safe pointer-events-none absolute inset-x-0 top-0 px-4 lg:px-6">
        <div className="flex items-center gap-2 pt-[10px] [&>*]:pointer-events-auto">
          <GlassButton
            size="md"
            aria-label={t("Back to the boards")}
            onClick={() => void flush().then(() => navigate({ to: "/canvas" }))}
          >
            <ArrowLeft className="h-5 w-5" />
          </GlassButton>
          <div className="glass flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full px-4 lg:max-w-sm">
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                schedule({ title: event.target.value });
              }}
              placeholder={t("Untitled board")}
              aria-label={t("Board title")}
              className="relative z-10 min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={() => void flush()}
              className="relative z-10 flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
              title={t("Boards save themselves. Click to save right now.")}
            >
              {saving ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              {saving ? t("Saving…") : t("Saved")}
            </button>
          </div>
          <div className="hidden flex-1 lg:block" />
          <GlassButton
            size="md"
            aria-label={t("Show the whole board")}
            title={t("Show the whole board")}
            onClick={fit}
          >
            <Maximize className="h-[18px] w-[18px]" />
          </GlassButton>
          <GlassButton
            size="md"
            aria-label={t("Ask the AI")}
            title={t("Ask the AI")}
            onClick={() => setChatOpen(true)}
          >
            <Sparkles className="h-[18px] w-[18px]" />
          </GlassButton>
        </div>
      </header>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-3 pb-[calc(env(safe-area-inset-bottom)+14px)]">
        <div className="glass glass-solid pointer-events-auto flex max-w-full items-center rounded-full p-1.5">
          <div className="no-scrollbar relative z-10 flex items-center gap-1 overflow-x-auto">
            {COLORS.map((entry) => (
              <button
                key={entry}
                type="button"
                onClick={() => pickColor(entry)}
                aria-label={t("Color")}
                aria-pressed={color === entry}
                className={cn(
                  "mx-0.5 h-6 w-6 shrink-0 rounded-full border border-border",
                  color === entry && "outline outline-2 outline-offset-2 outline-primary",
                )}
                style={{ background: entry }}
              />
            ))}
            <span className="mx-1.5 h-5 w-px shrink-0 bg-border" />
            {SIZES.map((entry, index) => (
              <button
                key={entry.pen}
                type="button"
                onClick={() => pickSize(index)}
                aria-label={entry.label}
                title={entry.label}
                aria-pressed={size === index}
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full",
                  size === index && "bg-muted",
                )}
              >
                <i
                  className="rounded-full bg-foreground"
                  style={{ width: 5 + index * 5, height: 5 + index * 5 }}
                />
              </button>
            ))}
            {selected && (
              <>
                <span className="mx-1.5 h-5 w-px shrink-0 bg-border" />
                <button
                  type="button"
                  className={toolButton}
                  aria-label={t("Bring to front")}
                  title={t("Bring to front")}
                  onClick={() =>
                    commit([...itemsRef.current.filter((item) => item !== selected), selected])
                  }
                >
                  <BringToFront />
                </button>
                <button
                  type="button"
                  className={toolButton}
                  aria-label={t("Delete")}
                  title={t("Delete")}
                  onClick={() => remove(selected.id)}
                >
                  <Trash2 />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="glass glass-solid pointer-events-auto flex max-w-full items-center rounded-full p-1.5">
          <div className="no-scrollbar relative z-10 flex items-center gap-0.5 overflow-x-auto">
            {TOOLS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={cn(
                  toolButton,
                  tool === entry.id &&
                    "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                )}
                aria-label={entry.label}
                title={entry.label}
                aria-pressed={tool === entry.id}
                onClick={() => {
                  setTool(entry.id);
                  if (entry.id !== "select") setSelectedId(null);
                }}
              >
                {entry.icon}
              </button>
            ))}
            <button
              type="button"
              className={toolButton}
              aria-label={t("Add a photo")}
              title={t("Add a photo")}
              onClick={() => fileInput.current?.click()}
            >
              <ImagePlus />
            </button>
            <span className="mx-1 h-5 w-px shrink-0 bg-border" />
            <button
              type="button"
              className={toolButton}
              aria-label={t("Undo")}
              title={t("Undo")}
              disabled={!history.current.past.length}
              onClick={() => travel("past", "future")}
            >
              <Undo2 />
            </button>
            <button
              type="button"
              className={toolButton}
              aria-label={t("Redo")}
              title={t("Redo")}
              disabled={!history.current.future.length}
              onClick={() => travel("future", "past")}
            >
              <Redo2 />
            </button>
          </div>
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          void addImages([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
