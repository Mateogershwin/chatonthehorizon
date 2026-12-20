import { describe, expect, it } from "vitest";
import { membersIn, parseRoster } from "./voice-channels";

describe("voice roster", () => {
  it("reads the latest presence entry per person and skips people not in voice", () => {
    const roster = parseRoster({
      a: [{ channelId: "old" }, { channelId: "lounge", muted: true }],
      b: [{ channelId: "lounge", deafened: true, cam: true, sharing: true }],
      c: [{}],
    });
    expect(roster).toEqual({
      a: { channelId: "lounge", muted: true, deafened: false, cam: false, sharing: false },
      b: { channelId: "lounge", muted: false, deafened: true, cam: true, sharing: true },
    });
  });

  it("lists only the people in the given channel", () => {
    const roster = parseRoster({
      b: [{ channelId: "x" }],
      a: [{ channelId: "x" }],
      c: [{ channelId: "y" }],
    });
    expect(membersIn(roster, "x").map(([id]) => id)).toEqual(["a", "b"]);
    expect(membersIn(roster, "z")).toEqual([]);
  });
});
