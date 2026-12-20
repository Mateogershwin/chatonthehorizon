import { describe, expect, it } from "vitest";
import { livePresence } from "./presence";

describe("livePresence", () => {
  it("maps each connected user to the status they picked", () => {
    const m = livePresence({
      a: [{ at: 1, presence: "idle" }],
      b: [{ at: 1, presence: "dnd" }],
      c: [{ at: 1, presence: "invisible" }],
    });
    expect(m.get("a")).toBe("idle");
    expect(m.get("b")).toBe("dnd");
    expect(m.get("c")).toBe("invisible");
  });

  it("uses the newest tab when someone has several open", () => {
    const m = livePresence({ a: [{ presence: "online" }, { presence: "dnd" }] });
    expect(m.get("a")).toBe("dnd");
  });

  it("keeps older clients that don't send a status as connected", () => {
    const m = livePresence({ a: [{ at: 1 }], b: [{ presence: "nonsense" }] });
    expect(m.has("a")).toBe(true);
    expect(m.get("a")).toBeUndefined();
    expect(m.get("b")).toBeUndefined();
  });
});
