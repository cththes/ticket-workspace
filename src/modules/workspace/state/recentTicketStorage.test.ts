import { describe, expect, it } from "vitest";
import {
  RECENT_TICKETS_STORAGE_KEY,
  readRecentTicketIds,
  rememberRecentTicketId,
} from "./recentTicketStorage";
import type { KeyValueStorage } from "@/shared/browser/safeStorage";

const createMemoryStorage = (): KeyValueStorage => {
  const values = new Map<string, string>();

  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
};

describe("recentTicketStorage", () => {
  describe("readRecentTicketIds", () => {
    it("returns an empty list when storage is empty", () => {
      const storage = createMemoryStorage();

      expect(readRecentTicketIds(storage)).toEqual([]);
    });

    it("returns an empty list when storage is unavailable (null)", () => {
      expect(readRecentTicketIds(null)).toEqual([]);
    });

    it("returns an empty list for invalid JSON", () => {
      const storage = createMemoryStorage();
      storage.setItem(RECENT_TICKETS_STORAGE_KEY, "{not valid json");

      expect(readRecentTicketIds(storage)).toEqual([]);
    });

    it("returns an empty list when the stored value is not an array", () => {
      const storage = createMemoryStorage();
      storage.setItem(
        RECENT_TICKETS_STORAGE_KEY,
        JSON.stringify({ id: "TCK-1001" }),
      );

      expect(readRecentTicketIds(storage)).toEqual([]);
    });

    it("drops entries that are not non-empty strings", () => {
      const storage = createMemoryStorage();
      storage.setItem(
        RECENT_TICKETS_STORAGE_KEY,
        JSON.stringify(["TCK-1001", "", null, 42, {}, "TCK-1002"]),
      );

      expect(readRecentTicketIds(storage)).toEqual(["TCK-1001", "TCK-1002"]);
    });

    it("does not throw when the underlying storage.getItem throws", () => {
      const throwingStorage: KeyValueStorage = {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {},
        removeItem: () => {},
      };

      expect(readRecentTicketIds(throwingStorage)).toEqual([]);
    });
  });

  describe("rememberRecentTicketId", () => {
    it("keeps the latest 3 unique ticket ids, most recent first", () => {
      const storage = createMemoryStorage();

      rememberRecentTicketId("TCK-1001", storage);
      rememberRecentTicketId("TCK-1002", storage);
      rememberRecentTicketId("TCK-1003", storage);
      rememberRecentTicketId("TCK-1004", storage);
      rememberRecentTicketId("TCK-1002", storage);

      expect(
        JSON.parse(storage.getItem(RECENT_TICKETS_STORAGE_KEY) ?? "[]"),
      ).toEqual(["TCK-1002", "TCK-1004", "TCK-1003"]);
      expect(readRecentTicketIds(storage)).toEqual([
        "TCK-1002",
        "TCK-1004",
        "TCK-1003",
      ]);
    });

    it("does not duplicate an id that is opened repeatedly in a row", () => {
      const storage = createMemoryStorage();

      rememberRecentTicketId("TCK-1001", storage);
      rememberRecentTicketId("TCK-1001", storage);
      rememberRecentTicketId("TCK-1001", storage);

      expect(readRecentTicketIds(storage)).toEqual(["TCK-1001"]);
    });

    it("moves a re-opened ticket back to the front", () => {
      const storage = createMemoryStorage();

      rememberRecentTicketId("TCK-1001", storage);
      rememberRecentTicketId("TCK-1002", storage);
      rememberRecentTicketId("TCK-1001", storage);

      expect(readRecentTicketIds(storage)).toEqual(["TCK-1001", "TCK-1002"]);
    });

    it("ignores empty ticket ids", () => {
      const storage = createMemoryStorage();

      rememberRecentTicketId("", storage);

      expect(readRecentTicketIds(storage)).toEqual([]);
    });

    it("recovers from previously corrupted storage instead of throwing", () => {
      const storage = createMemoryStorage();
      storage.setItem(RECENT_TICKETS_STORAGE_KEY, "not json");

      rememberRecentTicketId("TCK-1001", storage);

      expect(readRecentTicketIds(storage)).toEqual(["TCK-1001"]);
    });

    it("does not throw when storage is unavailable (null)", () => {
      expect(() => rememberRecentTicketId("TCK-1001", null)).not.toThrow();
    });

    it("does not throw when the underlying storage.setItem throws (e.g. quota exceeded)", () => {
      const throwingStorage: KeyValueStorage = {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
        removeItem: () => {},
      };

      expect(() =>
        rememberRecentTicketId("TCK-1001", throwingStorage),
      ).not.toThrow();
    });
  });
});
