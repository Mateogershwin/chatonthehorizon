import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const answerTrivia = vi.fn();
vi.mock("@/lib/horizon/daily-trivia", async (orig) => ({
  ...(await orig<typeof import("@/lib/horizon/daily-trivia")>()),
  answerTrivia: (...a: unknown[]) => answerTrivia(...a),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { TriviaCard } from "./daily-trivia";
import type { TriviaState } from "@/lib/horizon/daily-trivia";

const later = new Date(Date.now() + 3_600_000).toISOString();
const base: TriviaState = {
  message_id: "m1",
  options: ["Venus", "Mars", "Jupiter", "Mercury"],
  closes_at: later,
  my_choice: null,
  answer: null,
  counts: null,
  answered: 3,
  right_count: null,
};

function show(state: TriviaState) {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <TriviaCard
        question="Which planet is known as the Red Planet?"
        state={state}
        loading={false}
      />
    </QueryClientProvider>,
  );
}

describe("TriviaCard", () => {
  it("hides results before you guess, then sends your guess", async () => {
    answerTrivia.mockResolvedValue({ correct: true, answer: 1, glomes: 15 });
    show(base);
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.getByText(/3 people answered/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Mars/ }));
    await waitFor(() => expect(answerTrivia).toHaveBeenCalledWith("m1", 1));
  });

  it("shows the right answer and counts after you guess, and locks the buttons", () => {
    show({ ...base, my_choice: 0, answer: 1, counts: [1, 3, 0, 0], answered: 4, right_count: 3 });
    expect(screen.getByText(/3 got it right \(75%\)/)).toBeTruthy();
    expect(screen.getByText("3 · 75%")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Venus/ }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("YOU")).toBeTruthy();
  });
});
