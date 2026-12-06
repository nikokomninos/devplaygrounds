import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import LandingPreview from "@/components/Playgrounds/LandingPreview";

vi.mock("motion/react", () => ({
  useInView: () => true,
  useReducedMotion: () => false,
}));

afterEach(() => vi.useRealTimers());

test("edits back to five before updating its result and repeats", () => {
  vi.useFakeTimers();
  render(<LandingPreview />);
  const source = screen.getByLabelText("C++ example source");

  function advance(duration: number) {
    act(() => vi.advanceTimersByTime(duration));
  }

  for (let cycle = 0; cycle < 2; cycle += 1) {
    expect(source).toHaveTextContent("third = 5;");
    expect(screen.getByText("Total: $25")).toBeInTheDocument();

    for (const duration of [3000, 200, 250, 200, 1000, 1200]) {
      advance(duration);
    }

    expect(source).toHaveTextContent("third = 9;");
    expect(screen.getByText("Total: $29")).toBeInTheDocument();
    advance(6500);
    expect(source).toHaveTextContent("third = 9");
    expect(source).not.toHaveTextContent("third = 9;");
    expect(screen.getByText("Total: $29")).toBeInTheDocument();

    for (const duration of [200, 250, 200, 1000]) {
      advance(duration);
    }

    expect(source).toHaveTextContent("third = 5;");
    expect(screen.getByText("Running…")).toBeInTheDocument();
    expect(screen.getByText("Total: $29")).toBeInTheDocument();
    advance(1200);
  }
});
