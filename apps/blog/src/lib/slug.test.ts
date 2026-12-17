import { describe, expect, it } from "vitest";
import { slugify } from "./slug.js";

describe("slugify", () => {
  it("keeps plain titles as before", () => {
    expect(slugify("Hello, World! 2026")).toBe("hello-world-2026");
  });

  it("transliterates Vietnamese instead of dropping letters", () => {
    expect(slugify("Đà Lạt mùa đông")).toBe("da-lat-mua-dong");
    expect(slugify("Chuyện nghề: Kafka ở Xendit")).toBe("chuyen-nghe-kafka-o-xendit");
  });

  it("turns underscores into hyphens so the slug passes the API's kebab-case check", () => {
    expect(slugify("snake_case title")).toBe("snake-case-title");
  });

  it("returns an empty string when nothing is left", () => {
    expect(slugify("!!! 🎉")).toBe("");
  });
});
