import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

const invitationToken = "a".repeat(64);

test("accept invitation validates once and completes under React StrictMode", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: `http://localhost:3000/accept-invitation?token=${invitationToken}`,
  });
  const previousFetch = globalThis.fetch;
  const previousApiUrl = process.env.NEXT_PUBLIC_API_URL;
  const globals = globalThis as typeof globalThis & Record<string, unknown>;
  let cleanup: () => void = () => {};
  const requestIdleCallback = () => 0;
  const cancelIdleCallback = () => undefined;
  Object.assign(dom.window, { requestIdleCallback, cancelIdleCallback });
  Object.assign(globals, {
    window: dom.window,
    self: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestIdleCallback,
    cancelIdleCallback,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: dom.window.navigator,
  });
  process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:5000/api/v1";

  const calls: Array<{ url: string; body?: string }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: typeof init?.body === "string" ? init.body : undefined });
    if (url.endsWith("/invitations/validate")) {
      return new Response(JSON.stringify({
        success: true,
        data: { email: "new.member@example.test", role: "Consultant", expiresAt: "2026-12-01T00:00:00.000Z" },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.endsWith("/auth/accept-invitation")) {
      return new Response(JSON.stringify({ success: true }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error(`Unexpected request: ${url}`);
  }) as typeof fetch;

  try {
    const React = await import("react");
    const { render, screen, fireEvent, cleanup: unmount } = await import("@testing-library/react");
    cleanup = unmount;
    const { default: AcceptInvitationPage } = await import("./page");

    render(
      <React.StrictMode>
        <AcceptInvitationPage />
      </React.StrictMode>,
      { container: dom.window.document.getElementById("root")! },
    );

    await screen.findByText("You were invited as a Consultant. Create your profile and password to join the workspace.");
    assert.equal(calls.filter(call => call.url.endsWith("/invitations/validate")).length, 1,
      "StrictMode effect replay must not consume the URL token or duplicate validation");
    assert.equal(dom.window.location.search, "", "the one-time token should be removed from the visible URL");

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "New Member" } });
    fireEvent.change(screen.getByLabelText("Create password"), { target: { value: "MemberPassword!2026" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "MemberPassword!2026" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form")!);

    await screen.findByText("Your account has been created. Sign in with your new password to continue.");
    assert.equal(calls.filter(call => call.url.endsWith("/auth/accept-invitation")).length, 1);
    const acceptPayload = JSON.parse(calls.find(call => call.url.endsWith("/auth/accept-invitation"))!.body!);
    assert.equal(acceptPayload.token, invitationToken);
    assert.equal(acceptPayload.name, "New Member");
    assert.equal(acceptPayload.password, "MemberPassword!2026");
  } finally {
    cleanup();
    // Drain queued React scheduler work while the test DOM is still installed.
    await new Promise<void>(resolve => setImmediate(resolve));
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = previousApiUrl;
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).self;
    delete (globalThis as Record<string, unknown>).document;
    delete (globalThis as Record<string, unknown>).HTMLElement;
    delete (globalThis as Record<string, unknown>).Node;
    delete (globalThis as Record<string, unknown>).MutationObserver;
    delete (globalThis as Record<string, unknown>).getComputedStyle;
    delete (globalThis as Record<string, unknown>).requestIdleCallback;
    delete (globalThis as Record<string, unknown>).cancelIdleCallback;
    delete (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT;
    dom.window.close();
  }
});
