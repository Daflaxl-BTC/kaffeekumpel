import { describe, it, expect } from "vitest";
import { SITE_URL, siteUrl } from "../lib/site";
import { appBaseUrl } from "../lib/api/groups";
import { tagUrl } from "../lib/tags";

describe("siteUrl", () => {
  it("nutzt in der Produktion immer die Adresse mit www, egal was die Variable sagt", () => {
    expect(siteUrl({ VERCEL_ENV: "production", NEXT_PUBLIC_APP_URL: "https://kaffeekumpel.vercel.app" })).toBe(
      "https://www.kaffeekumpel.eu",
    );
  });

  it("lässt lokal und in Vorschauen die Variable gelten", () => {
    expect(siteUrl({ NEXT_PUBLIC_APP_URL: "http://localhost:3000/" })).toBe("http://localhost:3000");
    expect(siteUrl({ VERCEL_ENV: "preview", NEXT_PUBLIC_APP_URL: "https://vorschau.example.org" })).toBe(
      "https://vorschau.example.org",
    );
  });

  it("fällt ohne brauchbare Variable auf die kanonische Adresse zurück", () => {
    expect(siteUrl({})).toBe(SITE_URL);
    expect(siteUrl({ NEXT_PUBLIC_APP_URL: "kaputt" })).toBe(SITE_URL);
  });

  it("gilt auch für Links in API-Antworten und für Schilder", () => {
    expect(appBaseUrl({ VERCEL_ENV: "production" })).toBe(SITE_URL);
    expect(tagUrl("H3K7QP2M")).toBe("https://www.kaffeekumpel.eu/n/H3K7QP2M");
  });
});
