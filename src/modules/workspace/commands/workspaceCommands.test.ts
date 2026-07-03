import { describe, expect, it, vi } from "vitest";
import { buildWorkspaceCommands } from "./workspaceCommands";
import type { Ticket } from "@/modules/tickets/model/ticket.types";

const makeTicket = (overrides: Partial<Ticket> = {}): Ticket => ({
  id: "TCK-1001",
  title: "Cannot connect to VPN",
  requesterName: "Anna Petrova",
  status: "new",
  priority: "medium",
  updatedAt: "2026-04-23T13:40:00.000Z",
  description: "",
  ...overrides,
});

const baseParams = () => ({
  onOpenTicketList: vi.fn(),
  onMarkTicketReviewed: vi.fn(),
  themeMode: "light" as const,
  onToggleTheme: vi.fn(),
});

describe("buildWorkspaceCommands", () => {
  it("does not include the ticket-only command when there is no current ticket", () => {
    const commands = buildWorkspaceCommands({
      currentTicket: null,
      ...baseParams(),
    });

    expect(commands.find((command) => command.id === "mark-ticket-reviewed")).toBeUndefined();
  });

  it("includes an enabled ticket-only command for a ticket that is not yet reviewed", () => {
    const commands = buildWorkspaceCommands({
      currentTicket: makeTicket({ status: "new" }),
      ...baseParams(),
    });

    const command = commands.find((c) => c.id === "mark-ticket-reviewed");
    expect(command).toBeDefined();
    expect(command?.disabled).toBe(false);
  });

  it("disables the ticket-only command once the current ticket is already reviewed", () => {
    const commands = buildWorkspaceCommands({
      currentTicket: makeTicket({ status: "reviewed" }),
      ...baseParams(),
    });

    const command = commands.find((c) => c.id === "mark-ticket-reviewed");
    expect(command?.disabled).toBe(true);
  });

  it("always includes the global open-ticket-list command, with or without a current ticket", () => {
    const withoutTicket = buildWorkspaceCommands({
      currentTicket: null,
      ...baseParams(),
    });
    const withTicket = buildWorkspaceCommands({
      currentTicket: makeTicket(),
      ...baseParams(),
    });

    expect(withoutTicket.find((c) => c.id === "open-ticket-list")?.scope).toBe("global");
    expect(withTicket.find((c) => c.id === "open-ticket-list")?.scope).toBe("global");
  });

  it("wires mark-ticket-reviewed to call onMarkTicketReviewed with the current ticket id", () => {
    const params = baseParams();
    const commands = buildWorkspaceCommands({
      currentTicket: makeTicket({ id: "TCK-2002" }),
      ...params,
    });

    commands.find((c) => c.id === "mark-ticket-reviewed")?.run();

    expect(params.onMarkTicketReviewed).toHaveBeenCalledWith("TCK-2002");
  });
});
