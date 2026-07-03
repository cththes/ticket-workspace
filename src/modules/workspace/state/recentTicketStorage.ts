import {
  getBrowserStorage,
  type KeyValueStorage,
} from "@/shared/browser/safeStorage";

export const RECENT_TICKETS_STORAGE_KEY = "ticket-workspace:recent-ticket-ids";
export const RECENT_TICKETS_LIMIT = 3;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

// Note: filtering out ids that no longer exist in the ticket API is
// intentionally NOT done here - this module only knows about storage, not
// about tickets. That reconciliation happens at the UI/API boundary (call
// site), so this module stays free of ticket business logic.
const parseRecentTicketIds = (rawValue: string | null): string[] => {
  if (!rawValue) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawValue);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  return parsed.filter(isNonEmptyString);
};

// Reads and writes are wrapped individually (not just the initial
// window.localStorage lookup in getBrowserStorage) because some environments
// - Safari private mode, quota-exceeded, sandboxed iframes - let the storage
// handle resolve fine but still throw from getItem/setItem at call time.
const safeGetItem = (storage: KeyValueStorage | null): string | null => {
  try {
    return storage?.getItem(RECENT_TICKETS_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
};

const safeSetItem = (storage: KeyValueStorage | null, value: string): void => {
  try {
    storage?.setItem(RECENT_TICKETS_STORAGE_KEY, value);
  } catch {
    // storage unavailable or full - degrade to a no-op rather than throw
  }
};

export const readRecentTicketIds = (
  storage: KeyValueStorage | null = getBrowserStorage(),
): string[] => {
  return parseRecentTicketIds(safeGetItem(storage));
};

export const rememberRecentTicketId = (
  ticketId: string,
  storage: KeyValueStorage | null = getBrowserStorage(),
) => {
  if (!isNonEmptyString(ticketId)) return;

  const recentIds = readRecentTicketIds(storage);
  // Truncating to RECENT_TICKETS_LIMIT at write time (rather than storing an
  // unbounded list and slicing at render time) keeps localStorage small and
  // means every reader sees an already-bounded list.
  const nextIds = [
    ticketId,
    ...recentIds.filter((recentId) => recentId !== ticketId),
  ].slice(0, RECENT_TICKETS_LIMIT);

  safeSetItem(storage, JSON.stringify(nextIds));
};
