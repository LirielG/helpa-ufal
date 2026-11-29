import {
  ApiError,
  CONNECTION_ERROR_MESSAGE,
  isConnectionFailure,
} from "@/services/apiError";

export interface ReportsListError {
  message: string;
  canRetry: boolean;
  isForbidden: boolean;
}

const GENERIC_LIST_ERROR_MESSAGE =
  "Não foi possível carregar as denúncias. Tente novamente.";

const GENERIC_DECISION_ERROR_MESSAGE =
  "Não foi possível registrar a decisão. Tente novamente.";

export const AUTHOR_CANNOT_DECIDE_MESSAGE =
  "Outro gestor precisa decidir sobre esta ação.";

export const COMPLETED_CANNOT_BE_REMOVED_MESSAGE =
  "Ações concluídas não podem ser removidas.";

/**
 * Maps `GET /reported-activities` errors to user-facing messages in Portuguese.
 *
 * Returns null for 401: the HTTP client already notifies the session handler,
 * which redirects to login without rendering an error on the screen.
 */
export function resolveReportsListError(
  error: unknown,
): ReportsListError | null {
  if (!(error instanceof ApiError)) {
    return {
      message: GENERIC_LIST_ERROR_MESSAGE,
      canRetry: true,
      isForbidden: false,
    };
  }

  if (error.status === 401) return null;

  if (isConnectionFailure(error)) {
    return {
      message: CONNECTION_ERROR_MESSAGE,
      canRetry: true,
      isForbidden: false,
    };
  }

  if (error.status === 403) {
    return {
      message: "Você não tem permissão para acessar a moderação de denúncias.",
      canRetry: false,
      isForbidden: true,
    };
  }

  if (error.status === 404) {
    return {
      message: "Denúncia não encontrada.",
      canRetry: false,
      isForbidden: false,
    };
  }

  return {
    message: GENERIC_LIST_ERROR_MESSAGE,
    canRetry: true,
    isForbidden: false,
  };
}

export type ModerationDecisionError =
  | { kind: "sessionExpired" }
  /** The queue no longer matches the server: the caller reloads it. */
  | { kind: "stale"; text: string }
  | { kind: "message"; text: string; canRetry: boolean };

/**
 * Decides how the decision modal reacts when
 * `POST /activities/:activityId/moderation-decisions` fails.
 */
export function resolveModerationDecisionError(
  error: unknown,
): ModerationDecisionError {
  if (!(error instanceof ApiError)) {
    return {
      kind: "message",
      text: GENERIC_DECISION_ERROR_MESSAGE,
      canRetry: true,
    };
  }

  if (error.status === 401) {
    return { kind: "sessionExpired" };
  }

  if (isConnectionFailure(error)) {
    return { kind: "message", text: CONNECTION_ERROR_MESSAGE, canRetry: true };
  }

  switch (error.code) {
    case "NO_OPEN_REPORTS":
      return { kind: "stale", text: "Essas denúncias já foram decididas." };
    case "REPORTS_CHANGED":
      return {
        kind: "stale",
        text: "As denúncias desta ação mudaram. Confira a lista atualizada.",
      };
    case "ACTIVITY_NOT_FOUND":
      return {
        kind: "stale",
        text: "Ação não encontrada. Ela pode ter sido excluída pelo autor.",
      };
    // The activity was completed after the queue loaded; reloading lets the
    // card disable "Remover ação".
    case "ACTIVITY_COMPLETED":
      return { kind: "stale", text: COMPLETED_CANNOT_BE_REMOVED_MESSAGE };
  }

  // Both a non-manager and the activity's own author get 403; the page only
  // reaches this modal for managers, so the author case is the one left.
  if (error.status === 403) {
    return {
      kind: "message",
      text: AUTHOR_CANNOT_DECIDE_MESSAGE,
      canRetry: false,
    };
  }

  return {
    kind: "message",
    text: GENERIC_DECISION_ERROR_MESSAGE,
    canRetry: true,
  };
}
