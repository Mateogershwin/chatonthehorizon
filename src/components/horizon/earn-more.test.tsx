import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ACHIEVEMENTS,
  Achievements,
  DAILY_QUESTS,
  DailyExtras,
  checkinAmount,
  isMissingSetup,
  progressOf,
  type EarnProgress,
} from "./earn-more";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("./cosmetics", () => ({ GlomeIcon: () => <span>G</span> }));

const sql = readFileSync(
  path.resolve(__dirname, "../../../docs/database/more_glome_rewards.sql"),
  "utf8",
);

const progress: EarnProgress = {
  messages_total: 120,
  messages_today: 4,
  dm_today: 0,
  server_today: 2,
  friends: 1,
  servers_joined: 0,
  servers_owned: 0,
  has_avatar: true,
  has_banner: false,
  has_bio: false,
  has_deco: false,
  account_days: 3,
  streak: 2,
};

describe("earn-more", () => {
  it("grows the check-in bonus by 10 a day, capped at day 7", () => {
    expect(checkinAmount(1)).toBe(50);
    expect(checkinAmount(2)).toBe(60);
    expect(checkinAmount(7)).toBe(110);
    expect(checkinAmount(40)).toBe(110);
  });

  it("measures progress from numbers and true/false flags", () => {
    expect(progressOf(progress, "messages_total", 100)).toBe(100);
    expect(progressOf(progress, "messages_total", 500)).toBe(120);
    expect(progressOf(progress, "has_avatar", 1)).toBe(1);
    expect(progressOf(progress, "has_bio", 1)).toBe(0);
    expect(progressOf(undefined, "friends", 5)).toBe(0);
  });

  it("keeps achievement and quest rewards in step with the SQL", () => {
    for (const a of ACHIEVEMENTS) expect(sql).toContain(`('${a.id}', ${a.reward})`);
    for (const q of DAILY_QUESTS)
      expect(sql).toMatch(new RegExp(`'${q.id}'\\s+THEN amt := ${q.reward};`));
  });

  it("recognises a not-yet-run database update", () => {
    expect(
      isMissingSetup({
        code: "PGRST205",
        message: "Could not find the table 'public.daily_rewards'",
      }),
    ).toBe(true);
    expect(
      isMissingSetup({
        code: "PGRST202",
        message: "Could not find the function public.claim_daily_spin",
      }),
    ).toBe(true);
    expect(isMissingSetup({ code: "P0001", message: "Already claimed today" })).toBe(false);
  });

  it("only lets finished quests be claimed", () => {
    render(
      <DailyExtras
        uid="me"
        ready
        claimed={[{ kind: "q:chat3", amount: 25 }]}
        progress={progress}
      />,
    );
    const [spin, chat3, server, dm, chat15] = screen.getAllByRole("button");
    expect(spin).toHaveTextContent("Spin");
    expect(spin).toBeEnabled();
    expect(chat3).toBeDisabled(); // already claimed today
    expect(server).toBeEnabled(); // 2 server messages today
    expect(dm).toBeDisabled(); // no DMs yet
    expect(chat15).toBeDisabled(); // 4 of 15
  });

  it("locks everything until the database update has run", () => {
    render(<Achievements uid="me" ready={false} claims={[]} progress={progress} />);
    for (const b of screen.getAllByRole("button")) expect(b).toBeDisabled();
  });

  it("shows unlocked achievements as claimable and earned ones as done", () => {
    render(<Achievements uid="me" ready claims={["ach:msg1"]} progress={progress} />);
    expect(screen.getByText("Earned ✓")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Claim" }).length).toBe(3); // avatar, chatterbox, first friend
  });
});
