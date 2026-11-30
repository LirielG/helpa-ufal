import { describe, expect, it } from "vitest";
import { BRAZILIAN_STATES, isBrazilianState } from "../brazilianStates";
import {
  loadMunicipalities,
  matchMunicipality,
  resolveCity,
} from "../municipalities";

describe("loadMunicipalities", () => {
  it.each(BRAZILIAN_STATES.map(({ code }) => code))(
    "has a municipality list for %s",
    async (code) => {
      expect((await loadMunicipalities(code)).length).toBeGreaterThan(0);
    },
  );

  it("lists only the municipalities of the given state, as IBGE spells them", async () => {
    const alagoas = await loadMunicipalities("AL");

    expect(alagoas).toContain("Maceió");
    expect(alagoas).toContain("Arapiraca");
    expect(alagoas).not.toContain("Recife");
  });

  it("accepts a lowercase state code", async () => {
    expect(await loadMunicipalities("al")).toBe(await loadMunicipalities("AL"));
  });

  it("rejects an unknown state", async () => {
    await expect(loadMunicipalities("XX")).rejects.toThrow();
  });
});

describe("isBrazilianState", () => {
  it.each(["AL", "al", "DF"])("accepts %s", (code) => {
    expect(isBrazilianState(code)).toBe(true);
  });

  it.each(["XX", "", "ALA"])("rejects %j", (code) => {
    expect(isBrazilianState(code)).toBe(false);
  });
});

describe("matchMunicipality", () => {
  const LIST = ["Maceió", "Olho d'Água das Flores", "Arapiraca"];

  it.each([
    ["Maceió", "Maceió"],
    ["maceio", "Maceió"],
    ["  MACEIÓ ", "Maceió"],
    ["olho d'agua   das flores", "Olho d'Água das Flores"],
  ])("matches %j to %j", (input, expected) => {
    expect(matchMunicipality(input, LIST)).toBe(expected);
  });

  it.each(["Recife", "Mace", ""])("finds no match for %j", (input) => {
    expect(matchMunicipality(input, LIST)).toBeUndefined();
  });
});

describe("resolveCity", () => {
  const ready = { status: "ready" as const, municipalities: ["Maceió"] };

  it("returns a city of the list with the IBGE spelling", () => {
    expect(resolveCity("Maceió", ready)).toEqual({ city: "Maceió" });
    expect(resolveCity(" maceio ", ready)).toEqual({ city: "Maceió" });
  });

  it("rejects a city outside the list", () => {
    expect(resolveCity("Recife", ready)).toEqual({
      error: "Escolha uma cidade da lista.",
    });
  });

  it("blocks the city while the list is not loaded", () => {
    expect(
      resolveCity("Maceió", { status: "loading", municipalities: [] }),
    ).toHaveProperty("error");
    expect(
      resolveCity("Maceió", { status: "error", municipalities: [] }),
    ).toHaveProperty("error");
  });
});
