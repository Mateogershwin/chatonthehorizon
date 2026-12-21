import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VideoSceneView, type VideoScene } from "./video-scenes";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn() } }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: undefined }) }));

const SCENES: VideoScene[] = [
  "logo",
  "profile",
  "chat",
  "themes",
  "plus",
  "plates",
  "decos",
  "tags",
  "checkin",
  "spin",
  "games",
  "shop",
  "servers",
  "channels",
  "bot",
  "invite",
  "mean",
  "reporting",
  "review",
  "ban",
];

describe("Watch & earn video scenes", () => {
  it.each(SCENES)("renders the %s scene", (scene) => {
    const { container } = render(<VideoSceneView scene={scene} seed="v1" step={0} />);
    expect(container.textContent?.length ?? 0).toBeGreaterThan(0);
  });

  it("tells the safety story with Cookieknight banning the rule breaker", () => {
    render(<VideoSceneView scene="ban" seed="v6" step={3} />);
    expect(screen.getAllByText("Cookieknight").length).toBeGreaterThan(0);
    expect(screen.getByText(/Grumble has been banned/)).toBeTruthy();
  });
});
