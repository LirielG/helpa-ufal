import { describe, it, expect, beforeEach, vi } from "vitest";
import { API, server, http, HttpResponse } from "@/test";
import {
  makeLoginRequest,
  makeRegisterRequest,
  makeUser,
  signIn,
  restoreSession,
  signOut,
} from "@/test";
import { setSessionExpiredHandler } from "@/services/session";
import { useAuthStore } from "@/stores/authStore";

function store() {
  return useAuthStore.getState();
}

describe("authStore", () => {
  beforeEach(() => {
    signOut();
  });

  describe("login", () => {
    it("stores the user from the response and returns success", async () => {
      const user = makeUser();
      server.use(
        http.post(`${API}/auth/login`, () => HttpResponse.json({ user })),
      );

      const result = await store().login(makeLoginRequest());

      expect(result).toBe("success");
      expect(store().user).toEqual(user);
      expect(store().isSessionVerified).toBe(true);
      expect(store().error).toBeNull();
      expect(store().isLoading).toBe(false);
    });

    it("returns failed, keeps user null and stores the translated message on failure", async () => {
      const onExpired = vi.fn();
      const unsubscribe = setSessionExpiredHandler(onExpired);

      server.use(
        http.post(`${API}/auth/login`, () =>
          HttpResponse.json(
            {
              status: 401,
              code: "UNAUTHENTICATED",
              message: "Invalid credentials.",
            },
            { status: 401 },
          ),
        ),
      );

      const result = await store().login(makeLoginRequest());
      unsubscribe();

      expect(result).toBe("failed");
      expect(store().user).toBeNull();
      expect(store().error).toBe("E-mail ou senha incorretos.");
      expect(store().isLoading).toBe(false);
      expect(onExpired).not.toHaveBeenCalled();
    });

    it("returns emailNotVerified without an error message on 403 EMAIL_NOT_VERIFIED", async () => {
      server.use(
        http.post(`${API}/auth/login`, () =>
          HttpResponse.json(
            {
              status: 403,
              code: "EMAIL_NOT_VERIFIED",
              message: "Email address not verified.",
            },
            { status: 403 },
          ),
        ),
      );

      const result = await store().login(makeLoginRequest());

      expect(result).toBe("emailNotVerified");
      expect(store().user).toBeNull();
      expect(store().error).toBeNull();
      expect(store().isLoading).toBe(false);
    });
  });

  describe("register", () => {
    it("returns once the account is created, without signing in", async () => {
      await store().register(makeRegisterRequest());

      expect(store().user).toBeNull();
      expect(store().isLoading).toBe(false);
    });

    // The sign-up screen translates the failure itself, since only it can put
    // a message on a form field.
    it("rethrows the API error without storing a message", async () => {
      server.use(
        http.post(`${API}/auth/register`, () =>
          HttpResponse.json(
            {
              status: 409,
              code: "ALREADY_IN_USE",
              message: "Email already in use.",
              details: { field: "email" },
            },
            { status: 409 },
          ),
        ),
      );

      const failure = store().register(makeRegisterRequest());

      await expect(failure).rejects.toMatchObject({
        status: 409,
        code: "ALREADY_IN_USE",
      });
      expect(store().error).toBeNull();
      expect(store().isLoading).toBe(false);
    });
  });

  describe("clearError", () => {
    it("clears the error without touching the user", async () => {
      server.use(
        http.post(`${API}/auth/login`, () =>
          HttpResponse.json(
            {
              status: 400,
              code: "VALIDATION_ERROR",
              message: "Validation error.",
            },
            { status: 400 },
          ),
        ),
      );
      await store().login(makeLoginRequest());

      store().clearError();

      expect(store().error).toBeNull();
      expect(store().user).toBeNull();
    });
  });

  describe("logout", () => {
    it("calls POST /auth/logout and clears the user on success", async () => {
      signIn();
      let logoutCalled = false;
      server.use(
        http.post(`${API}/auth/logout`, () => {
          logoutCalled = true;
          return new HttpResponse(null, { status: 204 });
        }),
      );

      await store().logout();

      expect(logoutCalled).toBe(true);
      expect(store().user).toBeNull();
      expect(store().isLoading).toBe(false);
    });

    // Fails open, and silently: an error left in the store would render on the
    // login screen the visitor is sent to right after.
    it("clears the user without surfacing an error when the API fails", async () => {
      signIn();
      server.use(
        http.post(`${API}/auth/logout`, () =>
          HttpResponse.json(
            {
              status: 400,
              code: "VALIDATION_ERROR",
              message: "Validation error.",
            },
            { status: 400 },
          ),
        ),
      );

      await store().logout();

      expect(store().user).toBeNull();
      expect(store().error).toBeNull();
      expect(store().isLoading).toBe(false);
    });
  });

  describe("persistence", () => {
    it("persists only the user under the helpa-auth key", async () => {
      const user = signIn();

      const raw = localStorage.getItem("helpa-auth");
      expect(raw).not.toBeNull();

      const persisted = JSON.parse(raw!);
      expect(persisted.state.user).toEqual(user);
      expect(persisted.state).not.toHaveProperty("error");
      expect(persisted.state).not.toHaveProperty("isLoading");
      // Persisting it would let a reload trust the stored user unchecked.
      expect(persisted.state).not.toHaveProperty("isSessionVerified");
    });
  });

  describe("verifySession", () => {
    function countMeRequests(respond: () => Response) {
      const calls = { count: 0 };
      server.use(
        http.get(`${API}/users/me`, () => {
          calls.count += 1;
          return respond();
        }),
      );
      return calls;
    }

    it("replaces the stored user with the server's on success", async () => {
      const stored = restoreSession({ fullName: "Nome Antigo" });
      countMeRequests(() =>
        HttpResponse.json({
          ...stored,
          fullName: "Nome do Servidor",
          registrationCode: "2026000001",
          course: null,
          cndb: null,
          totalWorkloadHours: 0,
        }),
      );

      await store().verifySession();

      expect(store().user).toEqual({
        id: stored.id,
        email: stored.email,
        fullName: "Nome do Servidor",
        userType: stored.userType,
        isManager: stored.isManager,
        createdAt: stored.createdAt,
      });
      expect(store().isSessionVerified).toBe(true);
    });

    // Same path as a 401 during use: the store does not clear anything itself.
    it("hands a 401 to the central session-expired handler", async () => {
      restoreSession();
      const onExpired = vi.fn();
      const unsubscribe = setSessionExpiredHandler(onExpired);
      countMeRequests(() => new HttpResponse(null, { status: 401 }));

      await store().verifySession();
      unsubscribe();

      expect(onExpired).toHaveBeenCalledOnce();
      expect(store().isSessionVerified).toBe(true);
    });

    it("drops the session through the central handler when the account is gone (404)", async () => {
      restoreSession();
      const onExpired = vi.fn();
      const unsubscribe = setSessionExpiredHandler(onExpired);
      countMeRequests(() => new HttpResponse(null, { status: 404 }));

      await store().verifySession();
      unsubscribe();

      expect(onExpired).toHaveBeenCalledOnce();
      expect(store().isSessionVerified).toBe(true);
    });

    it("keeps the user when the request gets no response", async () => {
      const user = restoreSession();
      countMeRequests(() => HttpResponse.error());

      await store().verifySession();

      expect(store().user).toEqual(user);
      expect(store().isSessionVerified).toBe(true);
    });

    it("skips the request when no user is stored", async () => {
      const calls = countMeRequests(() =>
        HttpResponse.json({ ...makeUser(), totalWorkloadHours: 0 }),
      );

      await store().verifySession();

      expect(calls.count).toBe(0);
      expect(store().isSessionVerified).toBe(true);
    });

    it("sends a single request for concurrent and repeated calls", async () => {
      const user = restoreSession();
      const calls = countMeRequests(() =>
        HttpResponse.json({ ...user, totalWorkloadHours: 0 }),
      );

      await Promise.all([store().verifySession(), store().verifySession()]);
      await store().verifySession();

      expect(calls.count).toBe(1);
    });

    it("does not bring back a user who logged out during the check", async () => {
      const user = restoreSession();
      countMeRequests(() =>
        HttpResponse.json({ ...user, totalWorkloadHours: 0 }),
      );

      const verification = store().verifySession();
      store().setUser(null);
      await verification;

      expect(store().user).toBeNull();
    });
  });

  it("marks the session verified on login", async () => {
    await store().login(makeLoginRequest());

    expect(store().isSessionVerified).toBe(true);
  });
});
