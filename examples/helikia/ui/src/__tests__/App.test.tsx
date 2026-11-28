import { render, screen } from "@testing-library/react";
import { describe, it, expect, beforeEach } from "vitest";
import { App } from "../App";

// App pulls in the whole Midnight provider stack through its imports. Rendering
// it in jsdom also checks that those modules load without a wallet present.
describe("App", () => {
  beforeEach(() => window.history.replaceState(null, "", "/"));

  it("opens on the landing page with the headline and the way into the demo", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Prove your age, only your age." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "try the demo" })).toHaveAttribute("href", "/shop");
    expect(screen.getByText("id photos stored")).toBeInTheDocument();
    expect(screen.getByText("how a pass travels")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "open a real pass" })).toHaveAttribute("href", expect.stringContaining("/verify?"));
  });

  it("opens the shop with checkout locked, and no wallet needed", () => {
    window.history.replaceState(null, "", "/shop");
    render(<App />);
    expect(screen.getByRole("link", { name: "helikia home" })).toBeInTheDocument();
    expect(screen.getByText("Checkout is locked")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Verify age with Helikia" })).toBeInTheDocument();
    expect(screen.getByText("What stayed on your device")).toBeInTheDocument();
  });

  it("shows the checker without a wallet", () => {
    window.history.replaceState(null, "", "/verify");
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Check a pass" })).toBeInTheDocument();
    expect(screen.getByLabelText("Contract address")).toBeInTheDocument();
  });

  it("asks the holder to connect a wallet and import a credential on /wallet", () => {
    window.history.replaceState(null, "", "/wallet?site=aa&session=bb");
    render(<App />);
    expect(screen.getByText("Connect Wallet")).toBeInTheDocument();
    expect(screen.getByText("Import a test credential")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prove I'm 18 or over" })).toBeDisabled();
  });
});
