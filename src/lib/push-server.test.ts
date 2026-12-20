import { describe, expect, it } from "vitest";
import { MAX_TARGETS, parsePushRequest, secretMatches } from "./push-server";
import { urlBase64ToUint8Array } from "./pwa";

const sub = { endpoint: "https://fcm.googleapis.com/x", p256dh: "k", auth: "a" };

describe("push requests from the database", () => {
  it("accepts a normal request", () => {
    const r = parsePushRequest({
      title: "Sam",
      body: "hi",
      url: "/app/dm/1",
      tag: "msg-1",
      subscriptions: [sub],
    });
    expect(r).toEqual({
      title: "Sam",
      body: "hi",
      url: "/app/dm/1",
      tag: "msg-1",
      subscriptions: [sub],
    });
  });

  it("rejects junk and drops bad addresses", () => {
    expect(parsePushRequest(null)).toBeNull();
    expect(parsePushRequest({ title: 1, subscriptions: [] })).toBeNull();
    const r = parsePushRequest({
      title: "x",
      subscriptions: [
        sub,
        { endpoint: "http://insecure", p256dh: "k", auth: "a" },
        { endpoint: "https://y" },
      ],
    });
    expect(r?.subscriptions).toEqual([sub]);
  });

  it("only links inside Horizon", () => {
    expect(
      parsePushRequest({ title: "x", url: "https://evil.example", subscriptions: [] })?.url,
    ).toBe("/app");
    expect(parsePushRequest({ title: "x", url: "//evil.example", subscriptions: [] })?.url).toBe(
      "/app",
    );
  });

  it("caps how many devices one message can reach", () => {
    const many = Array.from({ length: MAX_TARGETS + 5 }, (_, i) => ({
      ...sub,
      endpoint: `https://p/${i}`,
    }));
    expect(parsePushRequest({ title: "x", subscriptions: many })?.subscriptions).toHaveLength(
      MAX_TARGETS,
    );
  });
});

describe("shared secret", () => {
  const secret = "s".repeat(40);
  it("matches only the exact secret", () => {
    expect(secretMatches(`Bearer ${secret}`, secret)).toBe(true);
    expect(secretMatches(`Bearer ${secret}x`, secret)).toBe(false);
    expect(secretMatches(null, secret)).toBe(false);
  });
  it("refuses when no strong secret is set", () => {
    expect(secretMatches("Bearer short", "short")).toBe(false);
    expect(secretMatches("Bearer ", "")).toBe(false);
  });
});

describe("push key decoding", () => {
  it("decodes url-safe base64", () => {
    expect([...urlBase64ToUint8Array("AQID_-8")]).toEqual([1, 2, 3, 255, 239]);
  });
});
