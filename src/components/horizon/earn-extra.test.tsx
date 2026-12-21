import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DROP_PRIZES,
  DailyTrivia,
  INVITE_INVITEE,
  INVITE_INVITER,
  TRIVIA_RIGHT,
  TRIVIA_WRONG,
  WEEKLY_BONUS,
  WEEKLY_QUESTS,
  WeeklyQuests,
  formatCountdown,
  inviteRewardsDue,
} from "./earn-extra";
import { MORE_ACHIEVEMENTS, type EarnProgress } from "./earn-more";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("./cosmetics", () => ({ GlomeIcon: () => <span>G</span> }));

const sql = readFileSync(
  path.resolve(__dirname, "../../../docs/database/even_more_glome_rewards.sql"),
  "utf8",
);

const progress = {
  messages_week: 120,
  checkins_week: 2,
  servers_week: 3,
  reactions_week: 0,
  games_week: 4,
} as EarnProgress;

describe("earn-extra", () => {
  it("keeps rewards in step with the SQL", () => {
    for (const a of MORE_ACHIEVEMENTS) {
      expect(sql).toContain(`('${a.id}', ${a.reward})`);
      expect(sql).toMatch(new RegExp(`WHEN '${a.id}'\\s+THEN`));
    }
    for (const q of [...WEEKLY_QUESTS, WEEKLY_BONUS])
      expect(sql).toMatch(new RegExp(`'${q.id}'\\s+THEN amt := ${q.reward};`));
    expect(sql).toContain(
      `THEN ${DROP_PRIZES[0]} WHEN r < 0.8 THEN ${DROP_PRIZES[1]} WHEN r < 0.95 THEN ${DROP_PRIZES[2]} ELSE ${DROP_PRIZES[3]} END`,
    );
    expect(sql).toContain(`THEN ${TRIVIA_RIGHT} ELSE ${TRIVIA_WRONG} END`);
    expect(sql).toContain(`total := total + ${INVITE_INVITEE};`);
    expect(sql).toContain(`total := total + ${INVITE_INVITER};`);
  });

  it("every trivia answer points at one of its choices", () => {
    const rows = [...sql.matchAll(/\((\d+),\s+'(?:[^']|'')+',\s+ARRAY\[([^\]]+)\],\s+(\d+)\)/g)];
    expect(rows.length).toBeGreaterThanOrEqual(20);
    for (const [, , opts, answer] of rows) {
      const count = (opts!.match(/'(?:[^']|'')*'/g) ?? []).length;
      expect(Number(answer)).toBeLessThan(count);
    }
  });

  it("formats the drop countdown", () => {
    expect(formatCountdown(3 * 3600 + 5 * 60 + 9)).toBe("3h 05m");
    expect(formatCountdown(125)).toBe("2m 05s");
    expect(formatCountdown(-4)).toBe("0m 00s");
  });

  it("adds up invite rewards like the database does", () => {
    const base = {
      inviter: "alice",
      can_set: false,
      me_qualified: true,
      me_paid: false,
      paid_count: 9,
      invites: [
        { username: "a", qualified: true, paid: false },
        { username: "b", qualified: true, paid: false },
        { username: "c", qualified: false, paid: false },
      ],
    };
    // 100 for me + only one more paid invite before the cap of 10.
    expect(inviteRewardsDue(base)).toBe(INVITE_INVITEE + INVITE_INVITER);
    expect(inviteRewardsDue({ ...base, me_paid: true, paid_count: 10 })).toBe(0);
    expect(inviteRewardsDue({ ...base, inviter: null, paid_count: 0 })).toBe(2 * INVITE_INVITER);
  });

  it("only lets finished weekly quests be claimed, and the bonus after all five", () => {
    render(
      <WeeklyQuests uid="me" claimed={["wq:servers3"]} weekEnds="2099-01-05" progress={progress} />,
    );
    const [chat, checkin, servers, react, play, bonus] = screen.getAllByRole("button");
    expect(chat).toBeEnabled(); // 120/100
    expect(checkin).toBeDisabled(); // 2/5
    expect(servers).toBeDisabled(); // already claimed
    expect(react).toBeDisabled();
    expect(play).toBeDisabled();
    expect(bonus).toBeDisabled();
  });

  it("shows today's trivia and locks it once answered", () => {
    render(
      <DailyTrivia
        uid="me"
        trivia={{
          question: "What is Horizon's currency called?",
          options: ["Gems", "Glomes"],
          answered: true,
          answer: 1,
          amount: 40,
        }}
      />,
    );
    expect(screen.getByText("What is Horizon's currency called?")).toBeInTheDocument();
    for (const b of screen.getAllByRole("button")) expect(b).toBeDisabled();
    expect(screen.getByText(/You've answered today/)).toBeInTheDocument();
  });
});
