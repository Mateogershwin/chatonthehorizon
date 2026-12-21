import { describe, expect, it } from "vitest";
import {
  BOT_TUTORIAL_STEPS,
  EMPTY_TUTORIAL_VALUES,
  passed,
  sampleFor,
  stepIndex,
  TUTORIAL_FIELD,
  TUTORIAL_INVITE_LINK,
  tutorialProblem,
} from "./bot-tutorial";

const v = (over: Partial<typeof EMPTY_TUTORIAL_VALUES>) => ({ ...EMPTY_TUTORIAL_VALUES, ...over });

describe("bot tutorial steps", () => {
  it("goes bot page, commands, then joining with a code", () => {
    const order = BOT_TUTORIAL_STEPS.map((s) => s.target);
    expect(order.indexOf("bots-tab")).toBeLessThan(order.indexOf("add-command"));
    expect(order.indexOf("save-command")).toBeLessThan(order.indexOf("invite-input"));
    expect(new Set(order).size).toBe(order.length);
  });

  it("every typing step has a box to fill and something for the cursor to type", () => {
    for (const s of BOT_TUTORIAL_STEPS.filter((s) => s.action !== "click")) {
      expect(TUTORIAL_FIELD[s.target]).toBeTruthy();
      const filled = v({
        trigger: "hello",
        [TUTORIAL_FIELD[s.target]!]: sampleFor(s, v({ trigger: "hello" })),
      });
      expect(tutorialProblem(s.target, filled)).toBeNull();
    }
  });

  it("tracks which steps are finished", () => {
    const i = stepIndex("make-bot");
    expect(passed(i, "make-bot")).toBe(false);
    expect(passed(i + 1, "make-bot")).toBe(true);
  });

  it("checks the command and what is typed in chat", () => {
    expect(tutorialProblem("cmd-trigger", v({ trigger: "two words" }))).toMatch(/One word/);
    expect(tutorialProblem("cmd-trigger", v({ trigger: "ping" }))).toMatch(/Horizon's own/);
    expect(tutorialProblem("chat-input", v({ trigger: "wave", chat: "wave" }))).toMatch(
      /Start with a !/,
    );
    expect(tutorialProblem("chat-input", v({ trigger: "wave", chat: "!hello" }))).toMatch(/!wave/);
    expect(tutorialProblem("chat-input", v({ trigger: "wave", chat: "!Wave " }))).toBeNull();
    const step = BOT_TUTORIAL_STEPS[stepIndex("chat-input")]!;
    expect(sampleFor(step, v({ trigger: "!Wave" }))).toBe("!wave");
  });

  it("accepts the invite as a link or a bare code", () => {
    expect(
      tutorialProblem("invite-input", v({ invite: `https://${TUTORIAL_INVITE_LINK}` })),
    ).toBeNull();
    expect(tutorialProblem("invite-input", v({ invite: "sunrise-club" }))).toBeNull();
    expect(tutorialProblem("invite-input", v({ invite: "other" }))).toMatch(/not the invite/);
    expect(tutorialProblem("invite-input", v({}))).toMatch(/Paste/);
  });
});
