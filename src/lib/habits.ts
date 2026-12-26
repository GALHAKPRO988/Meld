import { t } from "@/lib/i18n";
import { db } from "@/lib/db";
export function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function buildHeatmapWeeks(today, months) {
  const end = new Date(`${today}T12:00:00`);
  const start = new Date(end);
  const dayOfMonth = start.getDate();
  start.setDate(1);
  start.setMonth(start.getMonth() - months);
  const lastDayOfStartMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  start.setDate(Math.min(dayOfMonth, lastDayOfStartMonth));
  const cursor = new Date(start);
  cursor.setDate(cursor.getDate() - ((cursor.getDay() + 6) % 7));
  const lastDay = new Date(end);
  lastDay.setDate(lastDay.getDate() - ((lastDay.getDay() + 6) % 7) + 6);
  const weeks: any[] = [];
  while (cursor <= lastDay) {
    const week: any[] = [];
    for (let day = 0; day < 7; day += 1) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}
export function dateOffset(dateString, offset) {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return localDateString(date);
}
export function completedDates(habitId, logs) {
  return [
    ...new Set(
      logs
        .filter((log) => log.habitId === habitId && log.completed)
        .map((log) => log.date)
        .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)),
    ),
  ].sort();
}
export function longestStreak(dates) {
  return streakRuns(dates).reduce((longest, run) => Math.max(longest, run.length), 0);
}
export function streakRuns(dates) {
  const runs: any[] = [];
  let length = 0;
  let previous: any = null;
  for (const date of dates) {
    length = previous && dateOffset(previous, 1) === date ? length + 1 : 1;
    runs.push({
      length,
      end: date,
    });
    previous = date;
  }
  return runs;
}
export function calculateStreak(habitId, logs) {
  const dates = completedDates(habitId, logs);
  const today = localDateString();
  const startDate = dates.includes(today) ? today : dateOffset(today, -1);
  const dateSet = new Set(dates);
  let current = 0;
  for (let date = startDate; dateSet.has(date); date = dateOffset(date, -1)) current += 1;
  const longest = longestStreak(dates);
  return {
    current,
    longest,
  };
}
export async function toggleHabitDay(habitId, dateStr) {
  if (dateStr !== localDateString())
    throw new Error(t("You can only check or uncheck today's habit."));
  const parsedDate = new Date(`${dateStr}T12:00:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dateStr) ||
    Number.isNaN(parsedDate.getTime()) ||
    localDateString(parsedDate) !== dateStr
  )
    throw new Error(t("The habit date is not valid."));
  const logId = `${habitId}:${dateStr}`;
  const existing = await db.habitLogs.get(logId);
  if (existing?.completed) {
    await db.habitLogs.put({
      ...existing,
      completed: false,
    });
    return;
  }
  const log = {
    id: logId,
    habitId,
    date: dateStr,
    completed: true,
    completedAt: Date.now(),
  };
  await db.habitLogs.put(log);
}
