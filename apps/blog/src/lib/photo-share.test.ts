import { describe, it, expect } from "vitest";
import { photoIdFromRoute, photoPageMeta, photoRouteId } from "./photo-share.js";

const photo = {
  id: 22,
  url: "https://blog-images.maneki.tech/photos/a.jpg",
  title: "Sunset",
  caption: "",
  location: "Da Lat, Vietnam",
  width: 2048,
  height: 1365,
};

describe("photo routes", () => {
  it("round-trips a photo id through its route id", () => {
    expect(photoRouteId(22)).toBe("photography/22");
    expect(photoIdFromRoute("photography/22")).toBe(22);
  });

  it("ignores other routes", () => {
    expect(photoIdFromRoute("photography")).toBeNull();
    expect(photoIdFromRoute("photography/abc")).toBeNull();
    expect(photoIdFromRoute("photography/22/x")).toBeNull();
    expect(photoIdFromRoute("post/22")).toBeNull();
  });
});

describe("photoPageMeta", () => {
  it("uses the caption as the description when there is one", () => {
    const meta = photoPageMeta({ ...photo, caption: "First light over the hills." }, "Kien Nguyen");
    expect(meta.title).toBe("Sunset");
    expect(meta.description).toBe("First light over the hills.");
  });

  it("falls back to the place, then to the author alone", () => {
    expect(photoPageMeta(photo, "Kien Nguyen").description).toBe("Photo by Kien Nguyen, Da Lat, Vietnam.");
    expect(photoPageMeta({ ...photo, location: " " }, "Kien Nguyen").description).toBe("Photo by Kien Nguyen.");
  });

  it("gives an untitled photo a plain title", () => {
    expect(photoPageMeta({ ...photo, title: "  " }, "Kien Nguyen").title).toBe("Photo");
  });

  it("points the preview at the full photo with its size and title as alt text", () => {
    expect(photoPageMeta(photo, "Kien Nguyen").image).toEqual({
      url: photo.url,
      width: 2048,
      height: 1365,
      alt: "Sunset",
    });
    const unknownSize = photoPageMeta({ ...photo, width: 0, height: 0 }, "Kien Nguyen").image;
    expect(unknownSize.width).toBeUndefined();
    expect(unknownSize.height).toBeUndefined();
  });

  it("makes a photo URL on this site absolute", () => {
    expect(photoPageMeta({ ...photo, url: "/api/images/photos/a.jpg" }, "Kien Nguyen").image.url).toBe(
      "https://kien.maneki.tech/api/images/photos/a.jpg",
    );
  });
});
