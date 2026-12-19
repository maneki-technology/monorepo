/**
 * Fixed content for the browser tests, so their results don't change with what the
 * live site holds. Creates the tables in the database at TURSO_URL (a local file in CI),
 * fills them, and writes the photo files to e2e/.fixture-images; copy that folder to
 * dist/fixture-images after the build, where the photo URLs point.
 *
 * Run: TURSO_URL=file:/tmp/blog-fixture.db tsx scripts/seed-fixture.ts
 * Refuses any database that already has posts, so it never writes over real content.
 */

import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { getDb } from "../plugins/db.js";
import { applyMigrations } from "../src/api/db/migrate.js";
import { DISPLAY_WIDTH, THUMB_LARGE_WIDTH, THUMB_MEDIUM_WIDTH, THUMB_SMALL_WIDTH } from "../src/lib/thumb-variants.js";

const IMAGES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../e2e/.fixture-images");
const IMAGES_URL = "/fixture-images";

const db = getDb();
await applyMigrations(db);
const existing = await db.execute("SELECT COUNT(*) AS n FROM posts");
if (Number(existing.rows[0].n) > 0) throw new Error("this database already has posts; seed an empty one");

const pages = [
  ["home", "Home", "Software engineer. Writing about systems, design and photography."],
  ["about", "About", "## Hi\n\nThe about page for the browser tests.\n\n## Work\n\nA few lines about work."],
  ["resume", "Resume", "## Experience\n\n### Engineer, Example Co\n\nBuilt things.\n\n## Skills\n\nTypeScript, Go."],
];

const posts = [
  ["2026-12-01-first-post", "First post", "## Intro\n\nHello.\n\n```ts\nconst a = 1;\n```", "2026-12-01"],
  ["2026-11-15-second-post", "Second post", "## Notes\n\nA [link](https://example.com).", "2026-11-15"],
  ["2026-10-20-third-post", "Third post", "## More\n\n![A photo](/fixture-images/photos/p01.jpg)", "2026-10-20"],
];

const projects = [
  ["example-dashboard", "Example dashboard", "A dashboard for the browser tests.", '["TypeScript","Lit"]', 1],
  ["example-api", "Example API", "An API for the browser tests.", '["Go","Kafka"]', 0],
];

const tags = [
  "street",
  "portrait",
  "landscape",
  "night",
  "architecture",
  "travel",
  "food",
  "film",
  "black-and-white",
  "sunset",
  "market",
  "coast",
];

type Place = [name: string, latitude: number, longitude: number];
type FixturePhoto = { title: string; caption: string; portrait: boolean; tags: string[]; place?: Place };

// Every title differs (the caption tests compare neighbours), and the first three are
// landscape: the gesture tests click and drag across the first photo's frame.
const photos: FixturePhoto[] = [
  {
    title: "Morning market",
    caption: "Stalls opening at dawn.",
    portrait: false,
    tags: ["market", "street", "travel"],
    place: ["Hanoi", 21.03, 105.85],
  },
  { title: "Noodle stall", caption: "", portrait: false, tags: ["food", "street"] },
  {
    title: "Harbour lights",
    caption: "Long exposure.",
    portrait: false,
    tags: ["night", "coast"],
    place: ["Da Nang", 16.05, 108.22],
  },
  {
    title: "Old quarter",
    caption: "",
    portrait: true,
    tags: ["street", "architecture"],
    place: ["Hanoi", 21.034, 105.852],
  },
  {
    title: "Rice terraces",
    caption: "After the rain.",
    portrait: false,
    tags: ["landscape", "travel"],
    place: ["Sa Pa", 22.34, 103.84],
  },
  { title: "Window light", caption: "", portrait: true, tags: ["portrait", "film"] },
  { title: "Sunset pier", caption: "", portrait: false, tags: ["sunset", "coast"], place: ["Hoi An", 15.88, 108.33] },
  { title: "Tower block", caption: "Looking up.", portrait: true, tags: ["architecture", "black-and-white"] },
  { title: "Night bus", caption: "", portrait: false, tags: ["night", "street", "film"] },
  { title: "Fishing boats", caption: "", portrait: false, tags: ["coast", "travel"] },
  { title: "Grandmother", caption: "At home.", portrait: true, tags: ["portrait", "black-and-white"] },
  { title: "Mountain road", caption: "", portrait: false, tags: ["landscape", "travel"] },
  { title: "Coffee", caption: "", portrait: false, tags: ["food"] },
  { title: "Last light", caption: "", portrait: true, tags: ["sunset", "landscape"] },
];

const exif = JSON.stringify({
  Make: "FUJIFILM",
  Model: "X-T5",
  LensModel: "XF23mmF1.4 R LM WR",
  FocalLength: "23 mm",
  FNumber: 2.8,
  ExposureTime: 0.004,
  ISO: 400,
  DateTimeOriginal: "2026:11:01 07:30:00",
});

rmSync(IMAGES_DIR, { recursive: true, force: true });
mkdirSync(resolve(IMAGES_DIR, "photos"), { recursive: true });
mkdirSync(resolve(IMAGES_DIR, "thumb"), { recursive: true });

/** Original JPEG plus the -t4 WebP variants the upload wizard makes, so srcsets resolve. */
async function writePhotoFiles(stem: string, width: number, height: number, hue: number) {
  const background = { r: (hue * 37) % 256, g: (hue * 91) % 256, b: (hue * 53) % 256 };
  const blank = sharp({ create: { width, height, channels: 3, background } });
  const original = await blank.jpeg({ quality: 70 }).toBuffer();
  await sharp(original).toFile(resolve(IMAGES_DIR, "photos", `${stem}.jpg`));
  for (const w of [THUMB_SMALL_WIDTH, THUMB_MEDIUM_WIDTH, THUMB_LARGE_WIDTH, DISPLAY_WIDTH]) {
    await sharp(original)
      .resize({ width: w })
      .webp({ quality: 60 })
      .toFile(resolve(IMAGES_DIR, "thumb", `${stem}-t4-w${w}.webp`));
  }
}

await db.batch(
  [
    ...pages.map(([slug, title, content]) => ({
      sql: "INSERT INTO pages (slug, title, content, status) VALUES (?, ?, ?, 'published')",
      args: [slug, title, content],
    })),
    ...posts.map(([slug, title, body, date]) => ({
      sql: `INSERT INTO posts (slug, title, body_md, excerpt, tags, status, created_at, published_at, preview_token)
            VALUES (?, ?, ?, ?, '["notes"]', 'published', ?, ?, lower(hex(randomblob(16))))`,
      args: [slug, title, body, `${title} excerpt.`, date, date],
    })),
    {
      sql: `INSERT INTO posts (slug, title, body_md, status, preview_token)
            VALUES ('draft-fixture', 'A draft', 'Not published.', 'draft', 'fixturepreviewtoken')`,
      args: [],
    },
    ...projects.map(([slug, title, description, tech, pinned], i) => ({
      sql: `INSERT INTO projects (slug, title, description, body_md, tech, pinned, sort_order, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'published')`,
      args: [slug, title, description, `## Overview\n\n${description}`, tech, pinned, i],
    })),
    {
      sql: "INSERT INTO albums (slug, title, description, status) VALUES ('vietnam', 'Vietnam', '', 'published')",
      args: [],
    },
    ...tags.map((name) => ({ sql: "INSERT INTO tags (name, slug) VALUES (?, ?)", args: [name, name] })),
  ],
  "write",
);

for (const [i, photo] of photos.entries()) {
  const stem = `p${String(i + 1).padStart(2, "0")}`;
  const [width, height] = photo.portrait ? [1600, 2400] : [2400, 1600];
  await writePhotoFiles(stem, width, height, i + 1);
  const [location, latitude, longitude] = photo.place ?? ["", null, null];
  const inserted = await db.execute({
    sql: `INSERT INTO photos (r2_key, url, thumbnail_url, title, caption, album_id, location, latitude, longitude,
            width, height, exif_json, sort_order, featured, status)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
    args: [
      `photos/${stem}.jpg`,
      `${IMAGES_URL}/photos/${stem}.jpg`,
      `${IMAGES_URL}/thumb/${stem}-t4-w800.webp`,
      photo.title,
      photo.caption,
      location,
      latitude,
      longitude,
      width,
      height,
      exif,
      i,
      i < 4 ? 1 : 0,
    ],
  });
  await db.batch(
    photo.tags.map((name) => ({
      sql: "INSERT INTO photo_tags (photo_id, tag_id) SELECT ?, id FROM tags WHERE name = ?",
      args: [Number(inserted.lastInsertRowid), name],
    })),
    "write",
  );
}

console.log(`Seeded fixture: ${posts.length} posts, ${projects.length} projects, ${photos.length} photos.`);
