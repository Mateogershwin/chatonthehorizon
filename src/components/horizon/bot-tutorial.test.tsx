import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BotTutorial } from "./bot-tutorial";
import { TUTORIAL_INVITE_LINK } from "@/lib/horizon/bot-tutorial";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const tour = (id: string) => document.querySelector(`[data-tour="${id}"]`) as HTMLElement;

describe("BotTutorial", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it("lets you click and type your way through both parts", () => {
    const onClose = vi.fn();
    render(<BotTutorial userName="Steve" onClose={onClose} />);
    expect(screen.getByText("Open your server")).toBeTruthy();

    // Clicking the wrong thing gives a hint and doesn't move on.
    fireEvent.click(tour("add-server"));
    expect(screen.getByText(/Not yet/)).toBeTruthy();

    fireEvent.click(tour("server"));
    fireEvent.click(tour("settings"));
    fireEvent.click(tour("bots-tab"));
    fireEvent.click(tour("new-bot"));
    fireEvent.change(tour("bot-name"), { target: { value: "Waffles" } });
    fireEvent.keyDown(tour("bot-name"), { key: "Enter" });
    fireEvent.click(tour("make-bot"));
    expect(screen.getByText("Waffles")).toBeTruthy();
    fireEvent.click(tour("add-command"));
    fireEvent.change(tour("cmd-trigger"), { target: { value: "wave" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.change(tour("cmd-reply"), { target: { value: "Hi {user}!" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(tour("save-command"));
    fireEvent.click(tour("close-settings"));

    // The chat checks you used your own command.
    fireEvent.change(tour("chat-input"), { target: { value: "!hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Type !wave exactly")).toBeTruthy();
    fireEvent.change(tour("chat-input"), { target: { value: "!wave" } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(tour("send"));
    expect(screen.getByText("Hi Steve!")).toBeTruthy();

    fireEvent.click(tour("add-server"));
    fireEvent.click(tour("join-tab"));
    expect(screen.getByText(TUTORIAL_INVITE_LINK)).toBeTruthy();
    fireEvent.change(tour("invite-input"), { target: { value: TUTORIAL_INVITE_LINK } });
    fireEvent.keyDown(tour("invite-input"), { key: "Enter" });
    fireEvent.click(tour("join-btn"));

    expect(screen.getByText("You did it!")).toBeTruthy();
    expect(localStorage.getItem("horizon:bot-tutorial-done")).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("plays by itself as a Watch & earn video and pays once at the end", async () => {
    vi.useFakeTimers();
    const onFinish = vi.fn();
    render(
      <BotTutorial
        userName="Steve"
        onClose={() => {}}
        autoplay
        onFinish={onFinish}
        rewardNote="Watch to the end to earn 150 Glomes"
      />,
    );
    expect(screen.getByText("Watch to the end to earn 150 Glomes")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Pause/ })).toBeTruthy();
    for (let i = 0; i < 400 && !screen.queryByText("You did it!"); i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
    }
    expect(screen.getByText("You did it!")).toBeTruthy();
    expect(screen.getByText("🌅 Sunrise Club")).toBeTruthy();
    expect(onFinish).toHaveBeenCalledTimes(1);
    // Starting again doesn't pay a second time.
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: /Watch it all/ }));
    for (let i = 0; i < 400 && !screen.queryByText("You did it!"); i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
