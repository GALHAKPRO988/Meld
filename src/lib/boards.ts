import { uid, type Board, type BoardItem } from "@/lib/db";

export const newBoard = (): Board => ({
  id: uid(),
  title: "",
  items: [],
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const round = (value: number) => Math.round(value * 10) / 10;

/** Smooth SVG path through x, y, x, y… points. */
export function strokePath(points: number[]): string {
  const [x = 0, y = 0] = points;
  // A tap: a line without length still paints its round cap.
  if (points.length < 4) return `M${x} ${y}l0 0`;
  let path = `M${x} ${y}`;
  for (let i = 2; i < points.length - 2; i += 2) {
    const midX = round((points[i]! + points[i + 2]!) / 2);
    const midY = round((points[i + 1]! + points[i + 3]!) / 2);
    path += `Q${points[i]} ${points[i + 1]} ${midX} ${midY}`;
  }
  return `${path}L${points[points.length - 2]} ${points[points.length - 1]}`;
}

/** Turns points in board units into an item, with the points relative to its corner. */
export function strokeItem(points: number[], color: string, size: number): BoardItem {
  const xs = points.filter((_, index) => index % 2 === 0);
  const ys = points.filter((_, index) => index % 2 === 1);
  const min = (values: number[]) => values.reduce((a, b) => Math.min(a, b), Infinity);
  const max = (values: number[]) => values.reduce((a, b) => Math.max(a, b), -Infinity);
  const x = min(xs);
  const y = min(ys);
  return {
    id: uid(),
    type: "stroke",
    x: round(x),
    y: round(y),
    w: round(max(xs) - x),
    h: round(max(ys) - y),
    color,
    size,
    points: points.map((value, index) => round(value - (index % 2 ? y : x))),
  };
}

const MIN_SIZE = 24;

/** Strokes stretch their points, photos keep their proportions and arrows can point anywhere. */
export function resizeItem(item: BoardItem, w: number, h: number): BoardItem {
  if (item.type === "arrow") return { ...item, w, h };
  const width = Math.max(MIN_SIZE, w);
  const height = Math.max(MIN_SIZE, h);
  if (item.type === "image") {
    const scale = Math.max(width / item.w, height / item.h);
    return { ...item, w: item.w * scale, h: item.h * scale };
  }
  if (item.type !== "stroke") return { ...item, w: width, h: height };
  // A straight line has no width or no height to stretch.
  const scaleX = item.w ? width / item.w : 1;
  const scaleY = item.h ? height / item.h : 1;
  return {
    ...item,
    w: item.w * scaleX,
    h: item.h * scaleY,
    points: item.points?.map((value, index) => round(value * (index % 2 ? scaleY : scaleX))),
  };
}

/** Smallest rectangle with everything inside, or null when the board is empty. */
export function boardBounds(items: BoardItem[]) {
  if (!items.length) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const item of items) {
    left = Math.min(left, item.x, item.x + item.w);
    top = Math.min(top, item.y, item.y + item.h);
    right = Math.max(right, item.x, item.x + item.w);
    bottom = Math.max(bottom, item.y, item.y + item.h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}
