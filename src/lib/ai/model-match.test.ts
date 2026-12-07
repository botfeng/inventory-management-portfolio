import { describe, expect, it } from "vitest";
import { extractModelToken, rankSimilarModels } from "@/lib/ai/model-match";

const products = [
  { model: "BXQ-40D4F风冷四门全冷冻" },
  { model: "BXQ-40N4(201)四门全冷冻" },
  { model: "BXQ-40N4四门双冷冻" },
  { model: "BXQ-60D6F风冷六门全冷冻" },
];

describe("model matching", () => {
  it("extracts an unformatted model token", () => {
    expect(extractModelToken("bxq04还有多少台")).toBe("BXQ04");
  });

  it("ranks transposed model numbers as candidates", () => {
    const matches = rankSimilarModels("bxq04", products);
    expect(matches.map((match) => match.product.model)).toEqual([
      "BXQ-40D4F风冷四门全冷冻",
      "BXQ-40N4(201)四门全冷冻",
      "BXQ-40N4四门双冷冻",
    ]);
  });

  it("tolerates transposed letters and numbers together", () => {
    const matches = rankSimilarModels("bqx04", products);
    expect(matches.map((match) => match.product.model)).toEqual([
      "BXQ-40D4F风冷四门全冷冻",
      "BXQ-40N4(201)四门全冷冻",
      "BXQ-40N4四门双冷冻",
    ]);
  });
});
