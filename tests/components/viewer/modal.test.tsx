import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Modal } from "@/components/ui/modal";

afterEach(cleanup);

describe("Modal", () => {
  it("moves focus inside, traps Tab, closes on Escape, and restores focus", () => {
    const trigger = document.createElement("button");
    trigger.textContent = "열기";
    document.body.appendChild(trigger);
    trigger.focus();
    const onClose = vi.fn();
    render(<Modal label="테스트 모달" onClose={onClose}><button>첫 번째</button><button>두 번째</button></Modal>);
    const first = screen.getByRole("button", { name: "첫 번째" });
    const second = screen.getByRole("button", { name: "두 번째" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    cleanup();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
