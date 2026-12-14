import { describe, it, expect } from "vitest";
import { formatAperture, formatCamera, formatExifDate, formatFocalLength, formatShutter } from "./exif-format.js";

describe("exif format", () => {
  it("shortens camera names from the photos on the site", () => {
    expect(formatCamera("RICOH IMAGING COMPANY, LTD.", "RICOH GR IV                     ")).toBe("Ricoh GR IV");
    expect(formatCamera("RICOH IMAGING COMPANY, LTD.", "RICOH GR III")).toBe("Ricoh GR III");
    expect(formatCamera("Canon", "Canon EOS R8")).toBe("Canon EOS R8");
    expect(formatCamera("FUJIFILM", "X-E5")).toBe("Fujifilm X-E5");
    expect(formatCamera("LEICA CAMERA AG", "LEICA Q3 43")).toBe("Leica Q3 43");
  });

  it("handles makers it does not know and missing parts", () => {
    expect(formatCamera("ACME OPTICS CORPORATION", "ACME Z1")).toBe("Acme optics Z1");
    expect(formatCamera("", "X100VI")).toBe("X100VI");
    expect(formatCamera("SONY", "")).toBe("Sony");
    expect(formatCamera(undefined, undefined)).toBe("");
  });

  it("formats EXIF dates", () => {
    expect(formatExifDate("2026:12:10 16:41:30")).toBe("10 Dec 2026, 16:41");
    expect(formatExifDate("2023:11:08 06:20:04")).toBe("8 Nov 2023, 06:20");
    expect(formatExifDate("2024:03:09")).toBe("9 Mar 2024");
    expect(formatExifDate("sometime")).toBe("sometime");
  });

  it("adds seconds to shutter speeds", () => {
    expect(formatShutter("1/500")).toBe("1/500s");
    expect(formatShutter("13")).toBe("13s");
    expect(formatShutter("1/60s")).toBe("1/60s");
    expect(formatShutter("")).toBe("");
  });

  it("formats apertures", () => {
    expect(formatAperture("f/4.0")).toBe("ƒ/4");
    expect(formatAperture("f/1.8")).toBe("ƒ/1.8");
    expect(formatAperture(2.8)).toBe("ƒ/2.8");
    expect(formatAperture(null)).toBe("");
  });

  it("writes focal lengths with one mm", () => {
    expect(formatFocalLength("18.3 mm")).toBe("18.3 mm");
    expect(formatFocalLength("35mm")).toBe("35 mm");
    expect(formatFocalLength(50)).toBe("50 mm");
    expect(formatFocalLength(undefined)).toBe("");
  });
});
