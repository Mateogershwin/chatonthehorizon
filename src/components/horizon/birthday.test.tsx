import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { canUseItem, collectionOf, itemInfo, missingShopRows } from "@/lib/cosmetics";
import {
  BIRTHDAY_GLOMES,
  daysIn,
  loadBirthdaysToday,
  type MyBirthday,
} from "@/lib/horizon/birthdays";

const { rpc, equip } = vi.hoisted(() => ({ rpc: vi.fn(), equip: vi.fn(async () => true) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("./app-context", () => ({
  useHorizon: () => ({
    uid: "u1",
    me: { id: "u1", display_name: "Pip", avatar_url: null, decoration: null },
  }),
}));
vi.mock("./items", () => ({ useEquip: () => equip }));

import { BirthdayGreeting, BirthdaySettings } from "./birthday";
import { BirthdayTag } from "./birthday-art";

const none: MyBirthday = {
  month: null,
  day: null,
  show_cake: true,
  locked_until: null,
  gift: "none",
};
let mine: MyBirthday | null;
let today: string[];

function show(ui: React.ReactElement) {
  return render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear();
  mine = none;
  today = [];
  rpc.mockImplementation(async (fn: string) => {
    if (!mine)
      return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    if (fn === "my_birthday") return { data: mine, error: null };
    if (fn === "birthdays_today") return { data: today, error: null };
    if (fn === "open_birthday_gift") return { data: { glomes: 250, new_item: true }, error: null };
    return { data: null, error: null };
  });
});
afterEach(() => {
  cleanup();
  rpc.mockReset();
  equip.mockClear();
});

describe("birthday settings", () => {
  it("saves a day and month, and only offers days the month has", async () => {
    show(<BirthdaySettings />);
    const day = await screen.findByLabelText<HTMLSelectElement>("Birthday day");
    fireEvent.change(day, { target: { value: "31" } });
    fireEvent.change(screen.getByLabelText("Birthday month"), { target: { value: "2" } });
    expect(day.value).toBe("0");
    expect(day.options).toHaveLength(30);
    fireEvent.change(day, { target: { value: "29" } });
    fireEvent.click(screen.getByRole("button", { name: "Save birthday" }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        "set_birthday",
        expect.objectContaining({ _month: 2, _day: 29, _show: true }),
      ),
    );
  });

  it("locks the date for 30 days, but still lets you hide the cake", async () => {
    mine = { ...none, month: 5, day: 4, locked_until: "2027-01-20T12:00:00Z" };
    show(<BirthdaySettings />);
    expect((await screen.findByLabelText<HTMLSelectElement>("Birthday day")).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Save birthday" })).toBeNull();
    fireEvent.click(screen.getByRole("switch"));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        "set_birthday",
        expect.objectContaining({ _month: 5, _day: 4, _show: false }),
      ),
    );
  });

  it("says it's almost ready until the database file has been run", async () => {
    mine = null;
    show(<BirthdaySettings />);
    await screen.findByText(/almost ready/);
  });
});

describe("on the day", () => {
  it("offers the gift once, opens it and lets you wear the cake", async () => {
    mine = { ...none, month: 5, day: 4, gift: "ready" };
    const first = show(<BirthdayGreeting />);
    fireEvent.click(await screen.findByRole("button", { name: "Open your birthday gift" }));
    fireEvent.click(await screen.findByRole("button", { name: "Wear the Birthday Cake" }));
    await waitFor(() => expect(equip).toHaveBeenCalledWith("deco", "bd_cake"));
    first.unmount();
    rpc.mockClear();
    show(<BirthdayGreeting />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("my_birthday"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays quiet on every other day", async () => {
    show(<BirthdayGreeting />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("my_birthday"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("puts a cake only by the names the database lists", async () => {
    today = ["a"];
    await loadBirthdaysToday();
    render(
      <>
        <BirthdayTag id="a" />
        <BirthdayTag id="b" />
      </>,
    );
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });
});

describe("the gift", () => {
  it("is never sold, and only people who were given it can wear it", () => {
    expect(itemInfo("deco", "bd_cake")).toMatchObject({ exclusive: true, hidden: true });
    expect(collectionOf("deco", "bd_cake")).toBe("bday");
    expect(missingShopRows().some((r) => r.key === "deco:bd_cake")).toBe(false);
    expect(canUseItem("deco", "bd_cake", { isOwner: false, owned: [] })).toBe(false);
    expect(canUseItem("deco", "bd_cake", { isOwner: false, owned: ["deco:bd_cake"] })).toBe(true);
  });

  it("matches the amount in the database file", () => {
    expect(readFileSync("docs/database/birthdays.sql", "utf8")).toContain(
      `amount constant int := ${BIRTHDAY_GLOMES};`,
    );
  });

  it("knows how long months are", () => {
    expect([1, 2, 4].map(daysIn)).toEqual([31, 29, 30]);
  });
});
