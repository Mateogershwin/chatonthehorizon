import { describe, expect, it } from "vitest";
import {
  activeMentionQuery,
  canMentionEveryone,
  mentionsEveryone,
  insertMention,
  matchMembers,
  mentionsUser,
  parseMentions,
  serverBadgeCount,
  titleWithCount,
  totalUnreadCount,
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

  it("handles @everyone separately from usernames", () => {
    expect(mentionsEveryone("heads up @everyone!")).toBe(true);
    expect(mentionsEveryone("@Everyone.")).toBe(true);
    expect(mentionsEveryone("everyone@everyone.com")).toBe(false);
    expect(parseMentions("@everyone and @sam")).toEqual(["sam"]);
    expect(splitMentions("hi @everyone")).toEqual([
      { type: "text", text: "hi " },
      { type: "everyone", text: "@everyone" },
    ]);
  });

  it("only lets the owner and Administrators ping @everyone", () => {
    const server = {
      ownerId: "owner",
      roles: [
        { id: "admin", permissions: ["administrator"] },
        { id: "mod", permissions: ["manage_messages"] },
      ],
      assignments: [
        { role_id: "admin", user_id: "ada" },
        { role_id: "mod", user_id: "mo" },
      ],
    };
    expect(canMentionEveryone(server, "owner")).toBe(true);
    expect(canMentionEveryone(server, "ada")).toBe(true);
    expect(canMentionEveryone(server, "mo")).toBe(false);
    expect(canMentionEveryone(server, "random")).toBe(false);
  });
});

describe("server badge count", () => {
  const map = {
    "channel:a": { count: 1, messages: 4, serverId: "s1" },
    "channel:b": { count: 0, messages: 2, serverId: "s1" },
    "channel:c": { count: 3, messages: 3, serverId: "s2" },
    "conversation:d": { count: 0, messages: 5, serverId: null },
  };
  it("counts every message on All messages", () => {
    expect(serverBadgeCount(map, "s1", "all")).toBe(6);
  });
  it("counts only pings on Only @mentions", () => {
    expect(serverBadgeCount(map, "s1", "mentions")).toBe(1);
  });
  it("shows nothing when muted", () => {
    expect(serverBadgeCount(map, "s2", "none")).toBe(0);
  });
  it("treats older saved mention-only counts as messages too", () => {
    expect(serverBadgeCount({ "channel:x": { count: 2, serverId: "s3" } }, "s3", "all")).toBe(2);
  });
});

describe("tab title count", () => {
  it("adds, replaces and removes the count", () => {
    expect(titleWithCount("Horizon", 1)).toBe("(1) Horizon");
    expect(titleWithCount("(1) Horizon", 3)).toBe("(3) Horizon");
    expect(titleWithCount("(3) Horizon", 0)).toBe("Horizon");
    expect(titleWithCount("Horizon", 150)).toBe("(99+) Horizon");
    expect(titleWithCount("(99+) Horizon", 2)).toBe("(2) Horizon");
  });
  it("totals DMs and servers by their notification choice", () => {
    const map = {
      "conversation:d": { count: 0, messages: 2, serverId: null },
      "channel:a": { count: 1, messages: 4, serverId: "all" },
      "channel:b": { count: 1, messages: 5, serverId: "mentions" },
      "channel:c": { count: 2, messages: 2, serverId: "none" },
    };
    expect(totalUnreadCount(map, (id) => id as "all" | "mentions" | "none")).toBe(7);
  });
});
