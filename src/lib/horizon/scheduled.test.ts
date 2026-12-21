import { describe, expect, it } from "vitest";
import {
  describeSendTime,
  fromLocalInput,
  quickTimes,
  scheduledForTarget,
  toLocalInput,
  validateSendTime,
  type ScheduledMessage,
} from "./scheduled";

const row = (o: Partial<ScheduledMessage>): ScheduledMessage => ({
  id: "x",
  author_id: "u",
  channel_id: null,
  conversation_id: null,
  content: "hi",
  send_at: "2026-12-22T10:00:00Z",
  failed_reason: null,
  created_at: "2026-12-21T10:00:00Z",
  ...o,
});

describe("scheduled messages", () => {
  it("round-trips datetime-local values in local time", () => {
    const d = new Date(2026, 11, 24, 18, 5);
    expect(toLocalInput(d)).toBe("2026-12-24T18:05");
    expect(fromLocalInput("2026-12-24T18:05")?.getTime()).toBe(d.getTime());
    expect(fromLocalInput("nope")).toBeNull();
  });

  it("checks the send time is 1 minute to 1 year ahead", () => {
    const now = new Date(2026, 11, 21, 12, 0);
    expect(validateSendTime(null, now)).toMatch(/Pick/);
    expect(validateSendTime(new Date(now.getTime() + 30_000), now)).toMatch(/1 minute/);
    expect(validateSendTime(new Date(now.getTime() + 400 * 86_400_000), now)).toMatch(/year/);
    expect(validateSendTime(new Date(now.getTime() + 3600_000), now)).toBeNull();
  });

  it("offers quick times that are all in the future", () => {
    const now = new Date(2026, 11, 21, 12, 0); // a Monday
    const q = quickTimes(now);
    expect(q.map((x) => x.label)).toEqual([
      "In 1 hour",
      "Today, 6 PM",
      "Tomorrow, 9 AM",
      "Monday, 9 AM",
    ]);
    for (const x of q) expect(validateSendTime(x.at, now)).toBeNull();
    // Next Monday is a week away, not today.
    expect(q[3]!.at.getDate()).toBe(28);
    // Late at night there's no "Today, 6 PM".
    expect(quickTimes(new Date(2026, 11, 21, 22, 0)).map((x) => x.label)).not.toContain(
      "Today, 6 PM",
    );
  });

  it("describes when it will send", () => {
    const now = new Date(2026, 11, 21, 12, 0);
    expect(describeSendTime(new Date(2026, 11, 21, 18, 0).toISOString(), now)).toMatch(
      /^Today at /,
    );
    expect(describeSendTime(new Date(2026, 11, 22, 9, 0).toISOString(), now)).toMatch(
      /^Tomorrow at /,
    );
    expect(describeSendTime(new Date(2027, 0, 5, 9, 0).toISOString(), now)).toMatch(/2027/);
  });

  it("lists only this chat's messages, soonest first", () => {
    const rows = [
      row({ id: "b", channel_id: "c1", send_at: "2026-12-23T00:00:00Z" }),
      row({ id: "a", channel_id: "c1", send_at: "2026-12-22T00:00:00Z" }),
      row({ id: "d", conversation_id: "c1" }),
      row({ id: "e", channel_id: "c2" }),
    ];
    expect(scheduledForTarget(rows, { kind: "channel", id: "c1" }).map((r) => r.id)).toEqual([
      "a",
      "b",
    ]);
    expect(scheduledForTarget(rows, { kind: "conversation", id: "c1" }).map((r) => r.id)).toEqual([
      "d",
    ]);
  });
});
