import { useCallback, useEffect, useState } from "react";
import { isBrazilianState } from "./brazilianStates";
import {
  loadMunicipalities,
  type MunicipalitiesStatus,
} from "./municipalities";

export interface MunicipalitiesState {
  status: MunicipalitiesStatus;
  municipalities: readonly string[];
  retry: () => void;
}

interface Outcome {
  request: string;
  status: "ready" | "error";
  municipalities: readonly string[];
}

const NONE: readonly string[] = [];

/** The municipalities of the chosen state, loaded once a valid state is set. */
export function useMunicipalities(state: string): MunicipalitiesState {
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const code = state.trim().toUpperCase();
  const valid = isBrazilianState(code);
  // Each state and retry is its own request, so an answer that arrives late
  // for a previous state is never shown for the current one.
  const request = `${code}#${attempt}`;

  useEffect(() => {
    if (!valid) return;

    let isMounted = true;
    loadMunicipalities(code).then(
      (municipalities) => {
        if (isMounted) setOutcome({ request, status: "ready", municipalities });
      },
      () => {
        if (isMounted) {
          setOutcome({ request, status: "error", municipalities: NONE });
        }
      },
    );

    return () => {
      isMounted = false;
    };
  }, [code, valid, request]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  if (!valid) return { status: "idle", municipalities: NONE, retry };
  if (outcome?.request !== request) {
    return { status: "loading", municipalities: NONE, retry };
  }
  return {
    status: outcome.status,
    municipalities: outcome.municipalities,
    retry,
  };
}
