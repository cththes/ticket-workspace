import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RECENT_TICKETS_STORAGE_KEY } from "@/modules/workspace/state/recentTicketStorage";
import type { Ticket } from "../model/ticket.types";
import { useTrackRecentTicket } from "./useTrackRecentTicket";

const makeTicket = (id: string): Ticket => ({
  id,
  title: "Cannot connect to VPN",
  requesterName: "Anna Petrova",
  status: "new",
  priority: "high",
  updatedAt: "2026-04-23T13:40:00.000Z",
  description: "VPN client fails after password rotation.",
});

const readStoredIds = (): string[] =>
  JSON.parse(window.localStorage.getItem(RECENT_TICKETS_STORAGE_KEY) ?? "[]");

describe("useTrackRecentTicket", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("does not record anything while the ticket has not resolved yet", () => {
    renderHook(({ ticket }) => useTrackRecentTicket(ticket), {
      initialProps: { ticket: undefined as Ticket | undefined },
    });

    expect(window.localStorage.getItem(RECENT_TICKETS_STORAGE_KEY)).toBeNull();
  });

  it("records the ticket id once the ticket resolves", () => {
    const { rerender } = renderHook(
      ({ ticket }) => useTrackRecentTicket(ticket),
      { initialProps: { ticket: undefined as Ticket | undefined } },
    );

    rerender({ ticket: makeTicket("TCK-1001") });

    expect(readStoredIds()).toEqual(["TCK-1001"]);
  });

  it("does not write again on re-render when the ticket id stays the same", () => {
    const ticket = makeTicket("TCK-1001");
    const { rerender } = renderHook(
      ({ ticket }) => useTrackRecentTicket(ticket),
      { initialProps: { ticket } },
    );

    // A fresh object with the same id (e.g. after a background refetch)
    // should not be treated as a new "open".
    rerender({ ticket: { ...ticket } });
    rerender({ ticket: { ...ticket, status: "reviewed" } });

    expect(readStoredIds()).toEqual(["TCK-1001"]);
  });

  it("moves the ticket to the front when the user navigates to a different ticket and back", () => {
    const { rerender } = renderHook(
      ({ ticket }) => useTrackRecentTicket(ticket),
      { initialProps: { ticket: makeTicket("TCK-1001") } },
    );

    rerender({ ticket: makeTicket("TCK-1002") });
    rerender({ ticket: makeTicket("TCK-1001") });

    expect(readStoredIds()).toEqual(["TCK-1001", "TCK-1002"]);
  });

  it("never records a ticket id when the route resolves to a not-found ticket", () => {
    const { rerender } = renderHook(
      ({ ticket }) => useTrackRecentTicket(ticket),
      { initialProps: { ticket: undefined as Ticket | undefined } },
    );

    // Simulates a bad/stale ticketId in the URL: the query settles but
    // finds nothing, so `ticket` stays undefined across re-renders.
    rerender({ ticket: undefined });

    expect(window.localStorage.getItem(RECENT_TICKETS_STORAGE_KEY)).toBeNull();
  });
});
