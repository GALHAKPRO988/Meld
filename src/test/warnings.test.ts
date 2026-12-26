import { describe, expect, it } from "vitest";
import { taskWarnings, warnText } from "@/lib/reminders";
import type { Task } from "@/lib/db";

const task = (due: number) =>
  ({ id: "t1", title: "Informe", status: "todo", hasTime: true, due }) as unknown as Task;

describe("early task warnings", () => {
  it("warns 2 hours before the due time", () => {
    const due = 10 * 3600_000;
    expect(
      taskWarnings([task(due)], 2, due - 2 * 3600_000 - 1000, due - 2 * 3600_000),
    ).toHaveLength(1);
    expect(taskWarnings([task(due)], 2, 0, due - 3 * 3600_000)).toHaveLength(0);
  });
  it("does not warn when set to 0 hours", () => {
    expect(taskWarnings([task(5000)], 0, 0, 10_000)).toHaveLength(0);
  });
  it("warning text", () => {
    expect(warnText("Informe", 2)).toBe("Hey, you have 2 hours left to do “Informe”");
  });
});
