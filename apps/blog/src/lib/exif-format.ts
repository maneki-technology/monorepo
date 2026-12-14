// Turns raw EXIF strings into short labels for display.

const MAKE_NAMES: Record<string, string> = {
  "ricoh imaging company, ltd.": "Ricoh",
  ricoh: "Ricoh",
  pentax: "Pentax",
  fujifilm: "Fujifilm",
  "leica camera ag": "Leica",
  "nikon corporation": "Nikon",
  nikon: "Nikon",
  sony: "Sony",
  "olympus corporation": "Olympus",
  "om digital solutions": "OM System",
  panasonic: "Panasonic",
  apple: "Apple",
  canon: "Canon",
  google: "Google",
  samsung: "Samsung",
  hasselblad: "Hasselblad",
  sigma: "Sigma",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function clean(value: unknown): string {
  return value == null ? "" : String(value).replace(/\s+/g, " ").trim();
}

function brand(make: string): string {
  const known = MAKE_NAMES[make.toLowerCase()];
  if (known) return known;
  const base = make.replace(/[,.]?\s+(corporation|corp\.?|co\.?,? ltd\.?|ltd\.?|inc\.?|ag|gmbh)$/i, "").trim();
  return base === base.toUpperCase() && base.length > 3 ? base[0] + base.slice(1).toLowerCase() : base;
}

/** "RICOH IMAGING COMPANY, LTD." + "RICOH GR IV" → "Ricoh GR IV". */
export function formatCamera(make: unknown, model: unknown): string {
  const rawMake = clean(make);
  let body = clean(model);
  const name = rawMake ? brand(rawMake) : "";
  if (!name) return body;
  // Models often repeat the maker ("Canon EOS R8", "LEICA Q3 43").
  const firstWord = rawMake.split(/[\s,]/)[0];
  for (const prefix of new Set([name, firstWord])) {
    if (prefix && body.toLowerCase().startsWith(prefix.toLowerCase() + " ")) {
      body = body.slice(prefix.length + 1).trim();
      break;
    }
  }
  return body ? `${name} ${body}` : name;
}

/** "2026:12:10 16:41:30" → "10 Dec 2026, 16:41". Other shapes are returned as they are. */
export function formatExifDate(value: unknown): string {
  const raw = clean(value);
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(raw);
  if (!m) return raw;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return raw;
  const date = `${Number(m[3])} ${month} ${m[1]}`;
  return m[4] ? `${date}, ${m[4]}:${m[5]}` : date;
}

/** "18.3 mm" or 18.3 → "18.3 mm". */
export function formatFocalLength(value: unknown): string {
  const raw = clean(value).replace(/\s*mm$/i, "");
  return raw ? `${raw} mm` : "";
}

/** "1/500" → "1/500s", "13" → "13s". */
export function formatShutter(value: unknown): string {
  const raw = clean(value);
  if (!raw) return "";
  return /s(ec)?$/i.test(raw) ? raw : `${raw}s`;
}

/** "f/4.0" or 4 → "ƒ/4". */
export function formatAperture(value: unknown): string {
  const raw = clean(value).replace(/^f\//i, "");
  if (!raw) return "";
  return `ƒ/${raw.replace(/\.0+$/, "")}`;
}
