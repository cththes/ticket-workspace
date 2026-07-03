import type { CommandDefinition } from "@/app/command-palette/commandPalette.types";
import type { AppThemeMode } from "@/theme";
import type { Ticket } from "@/modules/tickets/model/ticket.types";

export type BuildWorkspaceCommandsParams = {
  currentTicket: Ticket | null;
  onOpenTicketList: () => void;
  onMarkTicketReviewed: (ticketId: string) => void;
  themeMode: AppThemeMode;
  onToggleTheme: () => void;
};

export const buildWorkspaceCommands = ({
  currentTicket,
  onOpenTicketList,
  onMarkTicketReviewed,
  themeMode,
  onToggleTheme,
}: BuildWorkspaceCommandsParams): CommandDefinition[] => {
  const commands: CommandDefinition[] = [
    {
      id: "toggle-theme",
      title:
        themeMode === "dark" ? "Switch to light theme" : "Switch to dark theme",
      description:
        themeMode === "dark"
          ? "Use the light workspace theme."
          : "Use the dark workspace theme.",
      scope: "global",
      run: onToggleTheme,
    },
    {
      id: "open-ticket-list",
      title: "Open ticket list",
      description: "Go to the tickets queue.",
      scope: "global",
      run: onOpenTicketList,
    },
  ];

  if (!currentTicket) return commands;

  commands.push({
    id: "mark-ticket-reviewed",
    title: "Mark current ticket as reviewed",
    description: `Mark ${currentTicket.id} as reviewed.`,
    scope: "ticket",
    disabled: currentTicket.status === "reviewed",
    run: () => onMarkTicketReviewed(currentTicket.id),
  });

  return commands;
};
