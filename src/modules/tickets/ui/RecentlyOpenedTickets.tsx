import { Box, Chip, List, ListItemButton, ListItemText, Paper, Typography } from "@mui/material";
import { Link } from "react-router-dom";
import type { Ticket } from "../model/ticket.types";

type RecentlyOpenedTicketsProps = {
  tickets: Ticket[];
};

export function RecentlyOpenedTickets({ tickets }: RecentlyOpenedTicketsProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Typography variant="h6">Recently opened</Typography>
      {tickets.length === 0 ? (
        <Typography color="text.secondary" variant="body2">
          No recently opened tickets yet.
        </Typography>
      ) : (
        <List aria-label="recently opened tickets" dense disablePadding>
          {tickets.map((ticket) => (
            <ListItemButton
              key={ticket.id}
              component={Link}
              to={`/tickets/${ticket.id}`}
              sx={{ borderRadius: 1 }}
            >
              <ListItemText primary={`${ticket.id} · ${ticket.title}`} />
              <Box sx={{ ml: 1 }}>
                <Chip label={ticket.status} size="small" />
              </Box>
            </ListItemButton>
          ))}
        </List>
      )}
    </Paper>
  );
}
