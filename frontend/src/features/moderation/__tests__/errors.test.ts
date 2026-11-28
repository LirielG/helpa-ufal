import { describe, expect, it } from "vitest";
import {
  ApiError,
  CONNECTION_ERROR_MESSAGE,
  NETWORK_ERROR_STATUS,
} from "@/services/apiError";
import {
  resolveModerationDecisionError,
  resolveReportsListError,
} from "../errors";

describe("moderation error mapping", () => {
  describe("resolveReportsListError", () => {
    it("returns null on 401 so the session handler redirects silently", () => {
      expect(
        resolveReportsListError(new ApiError(401, "No token provided.")),
      ).toBeNull();
    });

    it("marks 403 as forbidden and non-retryable", () => {
      expect(
        resolveReportsListError(new ApiError(403, "User is not a manager.")),
      ).toEqual({
        message:
          "Você não tem permissão para acessar a moderação de denúncias.",
        canRetry: false,
        isForbidden: true,
      });
    });

    it("maps 404 to a non-retryable pt-BR message", () => {
      expect(
        resolveReportsListError(new ApiError(404, "Report not found.")),
      ).toEqual({
        message: "Denúncia não encontrada.",
        canRetry: false,
        isForbidden: false,
      });
    });

    it.each([NETWORK_ERROR_STATUS, 500, 503])(
      "reports a connection failure (%i) as retryable",
      (status) => {
        expect(
          resolveReportsListError(new ApiError(status, "Server down")),
        ).toEqual({
          message: CONNECTION_ERROR_MESSAGE,
          canRetry: true,
          isForbidden: false,
        });
      },
    );

    it("falls back to a generic retryable pt-BR message for unexpected errors", () => {
      expect(resolveReportsListError(new Error("boom"))).toEqual({
        message: "Não foi possível carregar as denúncias. Tente novamente.",
        canRetry: true,
        isForbidden: false,
      });
    });
  });

  describe("resolveModerationDecisionError", () => {
    const conflict = (code: string) =>
      new ApiError(409, "Conflict.", [], { code });

    it("signals session expiry on 401 without a message", () => {
      expect(
        resolveModerationDecisionError(new ApiError(401, "No token provided.")),
      ).toEqual({ kind: "sessionExpired" });
    });

    it.each([
      ["NO_OPEN_REPORTS", "Essas denúncias já foram decididas."],
      [
        "REPORTS_CHANGED",
        "As denúncias desta ação mudaram. Confira a lista atualizada.",
      ],
    ])("asks to reload the queue on %s", (code, text) => {
      expect(resolveModerationDecisionError(conflict(code))).toEqual({
        kind: "stale",
        text,
      });
    });

    it("asks to reload the queue when the activity no longer exists", () => {
      expect(
        resolveModerationDecisionError(
          new ApiError(404, "Activity not found.", [], {
            code: "ACTIVITY_NOT_FOUND",
          }),
        ),
      ).toMatchObject({ kind: "stale" });
    });

    it("blocks a retry when a completed activity cannot be removed", () => {
      expect(
        resolveModerationDecisionError(conflict("ACTIVITY_COMPLETED")),
      ).toEqual({
        kind: "message",
        text: "Ações concluídas não podem ser removidas.",
        canRetry: false,
      });
    });

    it("tells the author on 403 that another manager must decide", () => {
      expect(
        resolveModerationDecisionError(
          new ApiError(
            403,
            "Activity authors cannot moderate their own activity.",
          ),
        ),
      ).toEqual({
        kind: "message",
        text: "Outro gestor precisa decidir sobre esta ação.",
        canRetry: false,
      });
    });

    it("maps a connection failure to the shared retryable message", () => {
      expect(
        resolveModerationDecisionError(
          new ApiError(NETWORK_ERROR_STATUS, "Network Error"),
        ),
      ).toEqual({
        kind: "message",
        text: CONNECTION_ERROR_MESSAGE,
        canRetry: true,
      });
    });

    it("falls back to a retryable generic message", () => {
      expect(
        resolveModerationDecisionError(new ApiError(400, "Invalid body.")),
      ).toEqual({
        kind: "message",
        text: "Não foi possível registrar a decisão. Tente novamente.",
        canRetry: true,
      });
    });
  });
});
