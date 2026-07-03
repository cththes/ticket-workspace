import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Navigate, RouterProvider, createMemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppThemeProvider } from "@/app/theme/AppThemeProvider";
import { renderWithProviders } from "@/shared/testing/renderWithProviders";
import { resetMockTicketsForTests } from "@/modules/tickets/api/ticketsApi";
import { TicketDetailPage } from "@/modules/tickets/ui/TicketDetailPage";
import { TicketListPage } from "@/modules/tickets/ui/TicketListPage";
import { WorkspaceShell } from "./WorkspaceShell";

const renderWorkspaceAt = (initialPath: string) => {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <WorkspaceShell />,
        children: [
          { index: true, element: <Navigate to="/tickets" replace /> },
          { path: "tickets", element: <TicketListPage /> },
          { path: "tickets/:ticketId", element: <TicketDetailPage /> },
        ],
      },
    ],
    { initialEntries: [initialPath] },
  );

  renderWithProviders(
    <AppThemeProvider>
      <RouterProvider router={router} />
    </AppThemeProvider>,
  );

  return router;
};

const openPaletteWithKeyboard = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.keyboard("{Control>}k{/Control}");
  return screen.findByRole("dialog", { name: /command palette/i });
};

describe("WorkspaceShell - command palette integration", () => {
  beforeEach(() => {
    resetMockTicketsForTests();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("opens with the keyboard, marks the current ticket as reviewed, and reflects the new status", async () => {
    const user = userEvent.setup();
    renderWorkspaceAt("/tickets/TCK-1001");

    expect(
      await screen.findByText(/Cannot connect to VPN/),
    ).toBeInTheDocument();
    expect(screen.getByText("new")).toBeInTheDocument();

    const dialog = await openPaletteWithKeyboard(user);
    await user.type(
      within(dialog).getByPlaceholderText("Search commands"),
      "reviewed",
    );

    const option = await within(dialog).findByRole("option", {
      name: /mark current ticket as reviewed/i,
    });
    await user.click(option);

    expect(await screen.findByText("reviewed")).toBeInTheDocument();
    // The command palette closes via a MUI exit transition, so the dialog
    // node stays in the tree briefly after `open` flips to false.
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("does not offer the ticket-only command when there is no current ticket", async () => {
    const user = userEvent.setup();
    renderWorkspaceAt("/tickets");

    const dialog = await openPaletteWithKeyboard(user);

    expect(
      within(dialog).queryByRole("option", {
        name: /mark current ticket as reviewed/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole("option", { name: /open ticket list/i }),
    ).toBeInTheDocument();
  });

  it("navigates to the ticket list via the global Open ticket list command", async () => {
    const user = userEvent.setup();
    renderWorkspaceAt("/tickets/TCK-1001");

    const dialog = await openPaletteWithKeyboard(user);
    await user.click(
      within(dialog).getByRole("option", { name: /open ticket list/i }),
    );

    expect(
      await screen.findByRole("heading", { name: "Ticket queue" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Recently opened")).toBeInTheDocument();
    expect(screen.queryByLabelText("Operator draft")).not.toBeInTheDocument();
  });
});
