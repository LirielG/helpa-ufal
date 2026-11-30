import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import SigaaSyncService from "../SigaaSyncService.js";
import type { ISigaaScraperService } from "../ISigaaScraperService.js";
import type { ISigaaActivityRepository } from "@/repositories/sigaa/ISigaaActivityRepository.js";
import type { SigaaActivity } from "@prisma/client";

function mockScraper(
  overrides: Partial<ISigaaScraperService> = {},
): ISigaaScraperService {
  return {
    scrapeCurrentYearActivities: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
}

function mockRepository(
  overrides: Partial<ISigaaActivityRepository> = {},
): ISigaaActivityRepository {
  return {
    getLatestLastSeenAt: vi.fn().mockResolvedValue(null),
    upsertMany: vi.fn().mockResolvedValue(undefined),
    markInactiveBefore: vi.fn().mockResolvedValue(0),
    list: vi.fn().mockResolvedValue({ activities: [], total: 0 }),
    listDistinctTypes: vi.fn().mockResolvedValue([]),
    listDistinctDepartments: vi.fn().mockResolvedValue([]),
    ...overrides,
  } as unknown as ISigaaActivityRepository;
}

describe("SigaaSyncService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("syncIfNeeded — failure handling", () => {
    it("does not throw when scraper fails with network error", async () => {
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockRejectedValue(new Error("UNABLE_TO_VERIFY_LEAF_SIGNATURE")),
      });
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
      });

      await expect(syncService.syncIfNeeded()).resolves.toBeUndefined();
    });

    it("does not throw when scraper fails with timeout", async () => {
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockRejectedValue(new Error("The operation was aborted")),
      });
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
      });

      await expect(syncService.syncIfNeeded()).resolves.toBeUndefined();
    });

    it("does not upsert when scraper fails", async () => {
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockRejectedValue(new Error("ECONNREFUSED")),
      });
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
      });

      await syncService.syncIfNeeded();
      expect(repository.upsertMany).not.toHaveBeenCalled();
      expect(repository.markInactiveBefore).not.toHaveBeenCalled();
    });

    it("still returns existing data from repository when scraper fails", async () => {
      const existingActivities: SigaaActivity[] = [
        {
          id: "1",
          sigaaId: "100",
          title: "Existing Activity",
          type: "CURSO",
          normalizedType: "COURSE",
          department: "DEPT",
          isActive: true,
          lastSeenAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockRejectedValue(new Error("fetch failed")),
      });
      const repository = mockRepository({
        list: vi
          .fn()
          .mockResolvedValue({ activities: existingActivities, total: 1 }),
      });
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
      });

      await syncService.syncIfNeeded();
      const result = await repository.list({
        search: undefined,
        type: undefined,
        department: undefined,
        page: 1,
        limit: 10,
        orderBy: "lastSeenAt",
        order: "desc",
      });

      expect(result.activities).toHaveLength(1);
      expect(result.activities[0].title).toBe("Existing Activity");
    });
  });

  describe("syncIfNeeded — cache valid", () => {
    it("does not scrape when cache is still valid", async () => {
      const scraper = mockScraper();
      const repository = mockRepository({
        getLatestLastSeenAt: vi.fn().mockResolvedValue(new Date()),
      });
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 60 * 60 * 1000,
      });

      await syncService.syncIfNeeded();
      expect(scraper.scrapeCurrentYearActivities).not.toHaveBeenCalled();
    });
  });

  describe("syncIfNeeded — sync disabled", () => {
    it("does not scrape nor touch the repository when sync is disabled", async () => {
      const scraper = mockScraper();
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
        syncEnabled: false,
      });

      await expect(syncService.syncIfNeeded()).resolves.toBeUndefined();
      expect(repository.getLatestLastSeenAt).not.toHaveBeenCalled();
      expect(scraper.scrapeCurrentYearActivities).not.toHaveBeenCalled();
    });

    // The switch is deliberately scoped to syncIfNeeded: forceSync must keep
    // meaning "force", so an explicit sync still runs with the flag off.
    it("still scrapes on forceSync when sync is disabled", async () => {
      const scraper = mockScraper();
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
        syncEnabled: false,
      });

      await syncService.forceSync();
      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(1);
    });
  });

  describe("forceSync — empty result", () => {
    it("logs a warning and neither stores nor deactivates anything", async () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const scraper = mockScraper();
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
      });

      await syncService.forceSync();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("zero activities"),
      );
      expect(repository.upsertMany).not.toHaveBeenCalled();
      expect(repository.markInactiveBefore).not.toHaveBeenCalled();
    });
  });

  describe("syncIfNeeded — background sync", () => {
    const staleDate = new Date("2020-01-01T00:00:00Z");
    const storedActivity = { sigaaId: "1" } as never;

    function deferredScrape() {
      let resolve!: (value: never[]) => void;
      let reject!: (error: Error) => void;
      const promise = new Promise<never[]>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    it("returns before the scrape finishes when activities are stored, and scrapes once", async () => {
      const scrape = deferredScrape();
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi.fn().mockReturnValue(scrape.promise),
      });
      const repository = mockRepository({
        getLatestLastSeenAt: vi.fn().mockResolvedValue(staleDate),
      });
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
        syncEnabled: true,
      });

      await syncService.syncIfNeeded();

      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(1);
      expect(repository.upsertMany).not.toHaveBeenCalled();

      scrape.resolve([storedActivity]);
      await syncService.forceSync();
      expect(repository.upsertMany).toHaveBeenCalledTimes(1);
    });

    it("waits for the sync when no activity is stored", async () => {
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockResolvedValue([storedActivity]),
      });
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
        syncEnabled: true,
      });

      await syncService.syncIfNeeded();

      expect(repository.upsertMany).toHaveBeenCalledWith(
        [storedActivity],
        expect.any(Date),
      );
    });

    it("does not start a second scrape for listings during a background sync", async () => {
      const scrape = deferredScrape();
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi.fn().mockReturnValue(scrape.promise),
      });
      const repository = mockRepository({
        getLatestLastSeenAt: vi.fn().mockResolvedValue(staleDate),
      });
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
        syncEnabled: true,
      });

      await syncService.syncIfNeeded();
      await syncService.syncIfNeeded();
      await syncService.syncIfNeeded();

      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(1);
      scrape.resolve([storedActivity]);
    });

    it("logs a failed background sync without an unhandled rejection", async () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const unhandled = vi.fn();
      process.on("unhandledRejection", unhandled);
      const scrape = deferredScrape();
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi.fn().mockReturnValue(scrape.promise),
      });
      const repository = mockRepository({
        getLatestLastSeenAt: vi.fn().mockResolvedValue(staleDate),
      });
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
        syncEnabled: true,
      });

      try {
        await syncService.syncIfNeeded();
        scrape.reject(new Error("ECONNREFUSED"));
        await new Promise((r) => setTimeout(r, 0));

        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining("[SigaaSyncService]"),
          expect.any(Error),
        );
        expect(unhandled).not.toHaveBeenCalled();
      } finally {
        process.off("unhandledRejection", unhandled);
      }
    });
  });

  describe("syncIfNeeded — retry backoff after an unsuccessful attempt", () => {
    const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
    const storedActivity = { sigaaId: "1" } as never;

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function buildService(scraper: ISigaaScraperService) {
      return new SigaaSyncService({
        scraperService: scraper,
        activityRepository: mockRepository(),
        cacheTtlMs: 0,
        syncEnabled: true,
      });
    }

    it("does not scrape again within 15 minutes of a scrape that threw", async () => {
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockRejectedValue(new Error("ECONNREFUSED")),
      });
      const syncService = buildService(scraper);

      await syncService.syncIfNeeded();
      vi.advanceTimersByTime(FIFTEEN_MINUTES_MS - 1);
      await syncService.syncIfNeeded();

      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(1);
    });

    it("does not scrape again within 15 minutes of a scrape that came back empty", async () => {
      const scraper = mockScraper();
      const syncService = buildService(scraper);

      await syncService.syncIfNeeded();
      vi.advanceTimersByTime(FIFTEEN_MINUTES_MS - 1);
      await syncService.syncIfNeeded();

      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(1);
    });

    it("scrapes again once 15 minutes have passed since the failure", async () => {
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockRejectedValue(new Error("ECONNREFUSED")),
      });
      const syncService = buildService(scraper);

      await syncService.syncIfNeeded();
      vi.advanceTimersByTime(FIFTEEN_MINUTES_MS);
      await syncService.syncIfNeeded();

      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(2);
    });

    it("clears the backoff after a sync that stores activities", async () => {
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValue([storedActivity]),
      });
      const syncService = buildService(scraper);

      await syncService.syncIfNeeded();
      await syncService.forceSync();
      await syncService.syncIfNeeded();

      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(3);
    });

    it("forceSync scrapes even within the backoff", async () => {
      const scraper = mockScraper();
      const syncService = buildService(scraper);

      await syncService.syncIfNeeded();
      await syncService.forceSync();

      expect(scraper.scrapeCurrentYearActivities).toHaveBeenCalledTimes(2);
    });
  });

  describe("forceSync — concurrency", () => {
    it("does not trigger two scrapings for concurrent calls", async () => {
      let callCount = 0;
      const scraper = mockScraper({
        scrapeCurrentYearActivities: vi.fn().mockImplementation(async () => {
          callCount++;
          await new Promise((r) => setTimeout(r, 50));
          return [];
        }),
      });
      const repository = mockRepository();
      const syncService = new SigaaSyncService({
        scraperService: scraper,
        activityRepository: repository,
        cacheTtlMs: 0,
      });

      await Promise.all([syncService.forceSync(), syncService.forceSync()]);
      expect(callCount).toBe(1);
    });
  });
});
