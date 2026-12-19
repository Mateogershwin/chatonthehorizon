import { describe, expect, it } from "vitest";
import {
  activeMentionQuery,
  insertMention,
  matchMembers,
  mentionsUser,
  parseMentions,
  splitMentions,
} from "./mentions";

describe("mentions", () => {
  it("finds usernames and ignores emails", () => {
    expect(parseMentions("hey @Sam and @jo_1, mail me at a@b.com")).toEqual(["sam", "jo_1"]);
    expect(parseMentions("@x is too short")).toEqual([]);
  });

  it("drops a sentence-ending dot but keeps dots inside names", () => {
    expect(parseMentions("thanks @sam.")).toEqual(["sam"]);
    expect(parseMentions("hi @steve.g!")).toEqual(["steve.g"]);
  });

  it("knows when a message pings someone", () => {
    expect(mentionsUser("yo @Steve look", "steve")).toBe(true);
    expect(mentionsUser("yo @steven look", "steve")).toBe(false);
    expect(mentionsUser("hi", "")).toBe(false);
  });

  it("splits text for highlighting", () => {
    expect(splitMentions("hi @sam!")).toEqual([
      { type: "text", text: "hi " },
      { type: "mention", text: "@sam", username: "sam" },
      { type: "text", text: "!" },
    ]);
  });

  it("detects the @ being typed and inserts the chosen name", () => {
    expect(activeMentionQuery("hello @st", 9)).toEqual({ query: "st", start: 6 });
    expect(activeMentionQuery("hello @", 7)).toEqual({ query: "", start: 6 });
    expect(activeMentionQuery("a@b", 3)).toBeNull();
    expect(insertMention("hello @st", 6, 9, "steve")).toEqual({ text: "hello @steve ", caret: 13 });
    expect(insertMention("@st there", 0, 3, "steve")).toEqual({ text: "@steve there", caret: 7 });
  });

  it("ranks autocomplete matches and leaves out yourself", () => {
    const people = [
      { id: "1", username: "zed", display_name: "Steve Z" },
      { id: "2", username: "steve", display_name: "Steve" },
      { id: "3", username: "me", display_name: "Me" },
      { id: "4", username: "bestest", display_name: "Bea" },
    ];
    expect(matchMembers(people, "ste", "3").map((p) => p.id)).toEqual(["2", "1", "4"]);
  });
});
