import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import Flap from "../board/Flap";
import Blink from "../board/Blink";
import { syncedDelay } from "../../lib/boardSync";

describe("syncedDelay", () => {
  it("aligns to the global clock", () => {
    expect(syncedDelay(1000, 12_345)).toBe("-345ms");
    expect(syncedDelay(1000, 99_345)).toBe("-345ms");
  });
});

describe("Blink", () => {
  it("only applies the blink class when active", () => {
    const { container, rerender } = render(<Blink active={false}>x</Blink>);
    expect(container.firstElementChild?.className).toBe("");
    rerender(<Blink active>x</Blink>);
    expect(container.firstElementChild?.className).toBe("rb-blink");
  });
});

describe("Flap", () => {
  it("does not animate on first render", () => {
    render(<Flap flapKey="a">A</Flap>);
    expect(screen.getByText("A").className).toBe("rb-flap");
  });

  it("flips out with old content, then in with new content", () => {
    const { rerender } = render(<Flap flapKey="a">A</Flap>);
    rerender(<Flap flapKey="b">B</Flap>);

    const out = screen.getByText("A");
    expect(out.className).toContain("rb-flap--out");

    act(() => { fireEvent.animationEnd(out); });
    const inEl = screen.getByText("B");
    expect(inEl.className).toContain("rb-flap--in");

    act(() => { fireEvent.animationEnd(inEl); });
    expect(screen.getByText("B").className).toBe("rb-flap");
  });
});
