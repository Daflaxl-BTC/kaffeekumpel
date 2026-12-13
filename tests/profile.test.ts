import { describe, it, expect } from "vitest";
import { buildProfilePatch, ProfileSchema } from "../lib/api/profile";

describe("buildProfilePatch", () => {
  it("lässt nicht gesendete Felder unberührt", () => {
    const patch = buildProfilePatch(ProfileSchema.parse({ name: "Mia" }));
    expect(patch).toEqual({ name: "Mia" });
    expect("email" in patch).toBe(false);
    expect("paypal_handle" in patch).toBe(false);
  });

  it("löscht ein Feld nur, wenn es ausdrücklich leer gesendet wird", () => {
    const patch = buildProfilePatch(ProfileSchema.parse({ name: "Mia", email: "", paypalHandle: "" }));
    expect(patch).toEqual({ name: "Mia", email: null, paypal_handle: null });
  });

  it("übernimmt gesendete Werte und normalisiert den PayPal-Namen", () => {
    const patch = buildProfilePatch(ProfileSchema.parse({ name: "Mia", email: "mia@example.org", paypalHandle: "@miamuster" }));
    expect(patch.email).toBe("mia@example.org");
    expect(patch.paypal_handle).toBe("miamuster");
  });

  it("weist einen ungültigen PayPal-Namen ab", () => {
    expect(() => buildProfilePatch(ProfileSchema.parse({ name: "Mia", paypalHandle: "mia muster!" }))).toThrow();
  });
});
