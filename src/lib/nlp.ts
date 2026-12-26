import type { Priority } from "./db";
export interface ParsedQuickTask {
  title: string;
  due: number | null;
  hasTime: boolean;
  tags: string[];
  priority: Priority | null;
}
const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sábado: 6,
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};
function startOfDay(d: Date) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

/**
 * Parses English and Spanish quick-add text like "buy bread tomorrow at 10 #home !1"
 * or "comprar pan mañana a las 10 #casa !1".
 * Pure: `now` is injectable for tests.
 */
export function parseQuickTask(input: string, now: Date = new Date()): ParsedQuickTask {
  let text = ` ${input} `;
  const tags: any[] = [];
  let priority: any = null;
  let day: any = null;
  let hours: any = null;
  let minutes = 0;
  text = text.replace(/\s#([\p{L}\p{N}_-]+)/gu, (_, t) => {
    tags.push(t);
    return " ";
  });
  text = text.replace(/\s(?:!|p)([1-4])(?=\s)/gi, (_, p) => {
    priority = Number(p);
    return " ";
  });
  text = text.replace(
    /\s(at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?=\s)/i,
    (match, at, h, m, meridiem) => {
      let hh = Number(h);
      if ((!at && !meridiem) || hh > (meridiem ? 12 : 23)) return match;
      if (meridiem) hh = (hh % 12) + (/pm/i.test(meridiem) ? 12 : 0);
      hours = hh;
      minutes = m ? Math.min(59, Number(m)) : 0;
      return " ";
    },
  );
  if (hours === null)
    text = text.replace(
      /\s(?:a\s+las?\s+)?(\d{1,2})(?::(\d{2}))?(?:\s*(h|horas))?(?:\s+de\s+la\s+(mañana|tarde|noche))?(?=\s)/i,
      (match, h, m, hSuffix, period) => {
        if (!(/a\s+las?\s+/i.test(match) || m !== undefined || hSuffix !== undefined)) return match;
        let hh = Number(h);
        if (hh > 23) return match;
        if (period && /tarde|noche/i.test(period) && hh < 12) hh += 12;
        hours = hh;
        minutes = m ? Math.min(59, Number(m)) : 0;
        return " ";
      },
    );
  const today = startOfDay(now);
  text = text.replace(
    /\s(pasado\s+mañana|mañana|hoy|(?:the\s+)?day\s+after\s+tomorrow|tomorrow|today)(?=\s)/i,
    (_, w) => {
      const word = w.toLowerCase().replace(/\s+/g, " ");
      const d = new Date(today);
      if (word === "mañana" || word === "tomorrow") d.setDate(d.getDate() + 1);
      else if (word === "pasado mañana" || word.endsWith("day after tomorrow"))
        d.setDate(d.getDate() + 2);
      day = d;
      return " ";
    },
  );
  if (!day)
    text = text.replace(
      /\s(?:el\s+|este\s+|próximo\s+|proximo\s+|on\s+|this\s+|next\s+)?(lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?=\s)/i,
      (_, w) => {
        const target = WEEKDAYS[w.toLowerCase()] ?? 1;
        const d = new Date(today);
        let diff = (target - d.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        d.setDate(d.getDate() + diff);
        day = d;
        return " ";
      },
    );
  if (!day)
    text = text.replace(
      /\s(el|on|on\s+the)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\/(\d{1,2}))?(?=\s)/i,
      (match, word, first, second) => {
        // English dates are month/day, Spanish ones day/month.
        const monthFirst = second && word.toLowerCase() !== "el";
        const [dd, mm] = monthFirst ? [second, first] : [first, second];
        if (mm && (Number(mm) < 1 || Number(mm) > 12)) return match;
        const d = new Date(today);
        const dayNum = Number(dd);
        if (dayNum < 1 || dayNum > 31) return match;
        if (mm) d.setMonth(Number(mm) - 1);
        d.setDate(dayNum);
        if (d < today) {
          if (mm) d.setFullYear(d.getFullYear() + 1);
          else d.setMonth(d.getMonth() + 1);
        }
        day = d;
        return " ";
      },
    );
  let due: any = null;
  let hasTime = false;
  if (day || hours !== null) {
    const base = new Date(day ?? today);
    if (hours !== null) {
      base.setHours(hours, minutes, 0, 0);
      hasTime = true;
      if (!day && base.getTime() < now.getTime()) base.setDate(base.getDate() + 1);
    }
    due = base.getTime();
  }
  return {
    title: text.replace(/\s+/g, " ").trim(),
    due,
    hasTime,
    tags,
    priority,
  };
}
