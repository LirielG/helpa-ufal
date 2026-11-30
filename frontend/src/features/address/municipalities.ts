// The lists are generated from IBGE by `npm run ibge:sync`. Each state is its
// own lazy chunk, so the forms never wait on IBGE and only download the state
// that is picked.
const LOADERS = import.meta.glob<string[]>("./municipalities/*.json", {
  import: "default",
});

const cache = new Map<string, Promise<string[]>>();

export function loadMunicipalities(state: string): Promise<string[]> {
  const code = state.toUpperCase();
  const cached = cache.get(code);
  if (cached) return cached;

  const loader = LOADERS[`./municipalities/${code}.json`];
  if (!loader) {
    return Promise.reject(new Error(`No municipality list for "${state}".`));
  }

  // A failed chunk load (offline, or a deploy that replaced the hashes) is
  // dropped from the cache so that trying again really fetches it again.
  const promise = loader().catch((error: unknown) => {
    cache.delete(code);
    throw error;
  });
  cache.set(code, promise);
  return promise;
}

function comparable(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The IBGE spelling of a typed city, ignoring case, accents and extra spaces.
 * The browser's datalist filter is accent-sensitive, so "maceio" is a likely
 * entry for "Maceió".
 */
export function matchMunicipality(
  input: string,
  municipalities: readonly string[],
): string | undefined {
  const typed = comparable(input);
  if (!typed) return undefined;

  return municipalities.find((name) => comparable(name) === typed);
}

export type MunicipalitiesStatus = "idle" | "loading" | "ready" | "error";

/**
 * Checks the city against the loaded list, which the form schemas cannot see,
 * and returns it with the IBGE spelling. The blur already fixes the spelling,
 * but Enter submits the form without leaving the field. An empty city is left
 * to the schema's own "Informe a cidade" message.
 */
export function resolveCity(
  city: string,
  {
    status,
    municipalities,
  }: { status: MunicipalitiesStatus; municipalities: readonly string[] },
): { city: string } | { error: string } {
  if (status === "error") {
    return { error: "Não foi possível carregar as cidades. Tente de novo." };
  }
  if (status !== "ready") {
    return { error: "Aguarde a lista de cidades carregar." };
  }

  const match = matchMunicipality(city, municipalities);
  return match ? { city: match } : { error: "Escolha uma cidade da lista." };
}
