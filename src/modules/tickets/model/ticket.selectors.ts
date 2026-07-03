import type { Ticket } from "./ticket.types";

export const getTicketByIdMap = (tickets: readonly Ticket[]) =>
  new Map(tickets.map((ticket) => [ticket.id, ticket]));

// recentIds is the MRU-ordered id list from workspace/state storage; this
// selector is the "call site" that join it against live API data. Ids with
// no matching ticket (deleted/never existed/stale from a previous session)
// are silently dropped rather than rendered as broken entries - storage
// itself intentionally has no opinion on whether an id is still valid.
export const selectRecentOpenTickets = (
  tickets: readonly Ticket[],
  recentIds: readonly string[],
): Ticket[] => {
  const ticketsById = getTicketByIdMap(tickets);

  return recentIds
    .map((id) => ticketsById.get(id))
    .filter((ticket): ticket is Ticket => ticket !== undefined);
};
