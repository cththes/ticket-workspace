import { useEffect } from "react";
import { rememberRecentTicketId } from "@/modules/workspace/state/recentTicketStorage";
import type { Ticket } from "../model/ticket.types";

// Records an "opened ticket" only once the ticket has actually resolved via
// the API (not on the raw route param). A bogus/stale ticketId would
// otherwise evict a real recent entry from the 3-slot MRU list before it
// ever gets a chance to be filtered out at render time.
export function useTrackRecentTicket(ticket: Ticket | undefined) {
  const ticketId = ticket?.id;

  useEffect(() => {
    if (ticketId) {
      rememberRecentTicketId(ticketId);
    }
  }, [ticketId]);
}
