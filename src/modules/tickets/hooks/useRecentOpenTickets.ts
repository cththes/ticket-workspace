import { useGetTicketsQuery } from "../api/ticketsApi";
import { selectRecentOpenTickets } from "../model/ticket.selectors";
import { readRecentTicketIds } from "@/modules/workspace/state/recentTicketStorage";

// Reuses the same getTickets() cache entry the ticket list already
// subscribes to, so this never triggers an extra query. recentIds is read
// once per render rather than kept in component state: TicketListPage fully
// unmounts/remounts on every navigation away from and back to /tickets (it
// is a sibling route to the ticket detail page under one <Outlet/>), so a
// fresh read on mount is always up to date without needing a storage
// listener.
export function useRecentOpenTickets() {
  const { data: tickets = [] } = useGetTicketsQuery();
  const recentIds = readRecentTicketIds();

  return selectRecentOpenTickets(tickets, recentIds);
}
