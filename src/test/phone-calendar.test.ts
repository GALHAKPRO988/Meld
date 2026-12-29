import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  saveImportedEvents,
  simpleRepeat,
  toMeldEvents,
  type PhoneEvent,
} from "@/lib/phone-calendar";
import { getTrashItems } from "@/lib/trash";

const event = (partial: Partial<PhoneEvent>): PhoneEvent => ({
  id: "1",
  title: "Dentist",
  start: new Date(2026, 11, 28, 10).getTime(),
  end: new Date(2026, 11, 28, 11).getTime(),
  allDay: false,
  color: "#10b981",
  canceled: false,
  ...partial,
});

describe("phone calendar", () => {
  beforeEach(async () => {
    await Promise.all([db.events.clear(), db.trash.clear()]);
  });

  it("keeps the rules that Meld has and leaves the others", () => {
    const monday = new Date(2026, 11, 28);
    expect(simpleRepeat("FREQ=WEEKLY;WKST=MO;BYDAY=MO", monday)).toBe("weekly");
    expect(simpleRepeat("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", monday)).toBe("weekdays");
    expect(simpleRepeat("FREQ=YEARLY", monday)).toBe("yearly");
    expect(simpleRepeat("FREQ=WEEKLY;BYDAY=TU", monday)).toBeNull();
    expect(simpleRepeat("FREQ=DAILY;COUNT=3", monday)).toBeNull();
    expect(simpleRepeat("FREQ=WEEKLY;INTERVAL=2", monday)).toBeNull();
    expect(simpleRepeat("FREQ=MONTHLY", new Date(2026, 11, 31))).toBeNull();
  });

  it("moves all-day events from midnight UTC to midnight here", () => {
    const [result] = toMeldEvents(
      {
        events: [
          event({ allDay: true, start: Date.UTC(2026, 11, 25), end: Date.UTC(2026, 11, 26) }),
        ],
        dates: [],
      },
      "phone",
    );
    expect(result?.start).toBe(new Date(2026, 11, 25).getTime());
    expect(result?.end).toBe(new Date(2026, 11, 26).getTime());
  });

  it("separates the dates of a repeating event that has changes", () => {
    const start = Date.UTC(2026, 11, 28, 10);
    const results = toMeldEvents(
      {
        events: [
          event({ rrule: "FREQ=WEEKLY", duration: "P3600S" }),
          event({ id: "2", originalId: "1", canceled: true }),
        ],
        dates: [{ id: "1", start, end: start + 36e5 }],
      },
      "phone",
    );
    expect(results.map((result) => [result.id, result.repeat])).toEqual([
      ["phone:phone:1:2026-12-28", "none"],
    ]);
  });

  it("does not repeat events when merging twice, and keeps their tags", async () => {
    const events = toMeldEvents({ events: [event({})], dates: [] }, "phone");
    await saveImportedEvents(events, "merge");
    await db.events.update(events[0]!.id, { tagIds: ["health"] });
    await saveImportedEvents(
      toMeldEvents({ events: [event({ title: "Dentist (moved)" })], dates: [] }, "phone"),
      "merge",
    );
    expect(await db.events.count()).toBe(1);
    expect(await db.events.get(events[0]!.id)).toMatchObject({
      title: "Dentist (moved)",
      tagIds: ["health"],
    });
  });

  it("moves the calendar of Meld to the trash when replacing it", async () => {
    const [mine] = toMeldEvents({ events: [event({ title: "Mine" })], dates: [] }, "other");
    await db.events.add(mine!);
    await saveImportedEvents(toMeldEvents({ events: [event({})], dates: [] }, "phone"), "replace");
    expect((await db.events.toArray()).map((item) => item.title)).toEqual(["Dentist"]);
    expect(await getTrashItems()).toHaveLength(1);
  });
});
