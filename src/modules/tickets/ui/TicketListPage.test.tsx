import { screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderWithProviders } from "@/shared/testing/renderWithProviders";
import { rememberRecentTicketId } from "@/modules/workspace/state/recentTicketStorage";
import { resetMockTicketsForTests } from "../api/ticketsApi";
import { TicketListPage } from "./TicketListPage";

const renderTicketListPage = () =>
  renderWithProviders(
    <MemoryRouter initialEntries={["/tickets"]}>
      <TicketListPage />
    </MemoryRouter>,
  );

const findRecentlyOpenedList = () =>
  screen.findByRole("list", { name: "recently opened tickets" });

describe("TicketListPage - Recently opened", () => {
  beforeEach(() => {
    resetMockTicketsForTests();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("shows an empty state when there are no recently opened tickets", async () => {
    renderTicketListPage();

    expect(
      await screen.findByText("No recently opened tickets yet."),
    ).toBeInTheDocument();
  });

  it("renders only the last 3 opened tickets, most recent first", async () => {
    rememberRecentTicketId("TCK-1001");
    rememberRecentTicketId("TCK-1002");
    rememberRecentTicketId("TCK-1003");
    rememberRecentTicketId("TCK-1004");

    renderTicketListPage();

    const list = await findRecentlyOpenedList();
    const items = within(list).getAllByRole("link");
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("TCK-1004"),
      expect.stringContaining("TCK-1003"),
      expect.stringContaining("TCK-1002"),
    ]);
    expect(within(list).queryByText(/TCK-1001/)).not.toBeInTheDocument();
  });

  it("hides recent ids that no longer exist in the current ticket list", async () => {
    rememberRecentTicketId("TCK-1001");
    rememberRecentTicketId("TCK-DOES-NOT-EXIST");

    renderTicketListPage();

    const list = await findRecentlyOpenedList();
    const items = within(list).getAllByRole("link");
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain("TCK-1001");
  });
});
