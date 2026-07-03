import { describe, expect, it } from "vitest";
import { selectRecentOpenTickets } from "./ticket.selectors";
import type { Ticket } from "./ticket.types";

const makeTicket = (id: string): Ticket => ({
  id,
  title: `Ticket ${id}`,
  requesterName: "Anna Petrova",
  status: "new",
  priority: "medium",
  updatedAt: "2026-04-23T13:40:00.000Z",
  description: "",
});

describe("selectRecentOpenTickets", () => {
  it("returns tickets in the same order as the given recent ids", () => {
    const tickets = [makeTicket("TCK-1001"), makeTicket("TCK-1002")];

    expect(
      selectRecentOpenTickets(tickets, ["TCK-1002", "TCK-1001"]),
    ).toEqual([tickets[1], tickets[0]]);
  });

  it("drops ids that no longer exist in the current ticket list", () => {
    const tickets = [makeTicket("TCK-1001")];

    expect(
      selectRecentOpenTickets(tickets, ["TCK-1001", "TCK-DELETED"]),
    ).toEqual([tickets[0]]);
  });

  it("returns an empty list when there are no recent ids", () => {
    const tickets = [makeTicket("TCK-1001")];

    expect(selectRecentOpenTickets(tickets, [])).toEqual([]);
  });

  it("returns an empty list when none of the recent ids exist anymore", () => {
    expect(
      selectRecentOpenTickets([], ["TCK-1001", "TCK-1002"]),
    ).toEqual([]);
  });
});
