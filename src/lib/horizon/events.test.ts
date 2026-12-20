import { describe, expect, it } from "vitest";
import {
  canManageEvents,
  eventStatus,
  formatEventTime,
  sortEvents,
  validateEvent,
  type EventDraft,
} from "./events";
import type { ServerData } from "./data";

const NOW = new Date("2026-12-20T12:00:00Z").getTime();
const iso = (msFromNow: number) => new Date(NOW + msFromNow).toISOString();
const H = 60 * 60 * 1000;

describe("eventStatus", () => {
  it("is upcoming before the start, live during, ended after", () => {
    expect(eventStatus({ starts_at: iso(H), ends_at: null }, NOW)).toBe("upcoming");
    expect(eventStatus({ starts_at: iso(-H), ends_at: iso(H) }, NOW)).toBe("live");
    expect(eventStatus({ starts_at: iso(-3 * H), ends_at: iso(-H) }, NOW)).toBe("ended");
  });
  it("treats events with no end as two hours long", () => {
    expect(eventStatus({ starts_at: iso(-H), ends_at: null }, NOW)).toBe("live");
    expect(eventStatus({ starts_at: iso(-3 * H), ends_at: null }, NOW)).toBe("ended");
  });
});

describe("sortEvents", () => {
  it("puts live first, then upcoming soonest first, then ended", () => {
    const list = [
      { id: "ended", starts_at: iso(-5 * H), ends_at: null },
      { id: "later", starts_at: iso(5 * H), ends_at: null },
      { id: "live", starts_at: iso(-H), ends_at: null },
      { id: "soon", starts_at: iso(H), ends_at: null },
    ];
    expect(sortEvents(list, NOW).map((e) => e.id)).toEqual(["live", "soon", "later", "ended"]);
  });
});

describe("validateEvent", () => {
  const local = (ms: number) => {
    const d = new Date(NOW + ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const ok: EventDraft = {
    title: "Movie night",
    description: "",
    location: "",
    channelId: null,
    start: local(H),
    end: "",
  };
  it("accepts a normal event", () => expect(validateEvent(ok, NOW)).toBeNull());
  it("needs a name and a start", () => {
    expect(validateEvent({ ...ok, title: "  " }, NOW)).toMatch(/name/);
    expect(validateEvent({ ...ok, start: "" }, NOW)).toMatch(/starts/);
  });
  it("rejects past starts and ends before the start", () => {
    expect(validateEvent({ ...ok, start: local(-H) }, NOW)).toMatch(/future/);
    expect(validateEvent({ ...ok, end: local(30 * 60 * 1000) }, NOW)).toMatch(/after the start/);
    expect(validateEvent({ ...ok, end: local(2 * H) }, NOW)).toBeNull();
  });
  it("rejects events more than a year away", () => {
    expect(validateEvent({ ...ok, start: local(400 * 24 * H) }, NOW)).toMatch(/year/);
  });
});

describe("formatEventTime", () => {
  it("says Today and Tomorrow", () => {
    const now = new Date(2026, 11, 20, 9, 0);
    expect(formatEventTime(new Date(2026, 11, 20, 19, 30).toISOString(), now)).toMatch(
      /^Today at /,
    );
    expect(formatEventTime(new Date(2026, 11, 21, 19, 30).toISOString(), now)).toMatch(
      /^Tomorrow at /,
    );
    expect(formatEventTime(new Date(2026, 11, 27, 19, 30).toISOString(), now)).not.toMatch(
      /^(Today|Tomorrow)/,
    );
  });
});

describe("canManageEvents", () => {
  const base = {
    server: { owner_id: "owner" },
    roles: [],
    assignments: [],
  } as unknown as ServerData;
  it("lets the owner, Manage Events and Manage Server schedule events", () => {
    expect(canManageEvents(base, "owner")).toBe(true);
    expect(canManageEvents(base, "someone")).toBe(false);
    for (const perm of ["manage_events", "manage_server", "administrator"]) {
      const data = {
        ...base,
        roles: [{ id: "r", permissions: [perm] }],
        assignments: [{ role_id: "r", user_id: "mod" }],
      } as unknown as ServerData;
      expect(canManageEvents(data, "mod")).toBe(true);
    }
  });
});
