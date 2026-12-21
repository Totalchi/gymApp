import { expect, it } from "vitest";
import { gear, starter } from "./starter";
import { guide, matchingIds } from "./exerciseGuide";
import sizes from "./photoSizes.json";

it("covers every quick-start movement and uses real catalog ids", () => {
  for (const equipment of gear)
    for (const day of starter({ equipment, days: [1, 3], minutes: 60 }))
      for (const e of day.items) {
        expect(guide(e.id)).toHaveLength(4);
        expect(Object.hasOwn(sizes.bytes, e.id)).toBe(true);
      }
});
it("matches Dutch names and personal labels including accents and punctuation", () => {
  const labels = new Map([["mine", "Câble, rood (4)"]]);
  expect([...matchingIds(" CABLE, rood (4) ", labels)]).toEqual(["mine"]);
  expect(matchingIds("kniebuiging", labels).has("Bodyweight_Squat")).toBe(true);
  expect(matchingIds(" ", labels).size).toBe(0);
  expect(guide("constructor")).toBeUndefined();
});
