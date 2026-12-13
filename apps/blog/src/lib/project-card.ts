/** Up to three initials from a project title, e.g. "Transaction Monitoring System" → "TMS". */
export function projectInitials(title: string): string {
  const words = title
    .replace(/[’']s\b/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const capitalised = words.filter((w) => /^\p{Lu}/u.test(w));
  return (capitalised.length > 0 ? capitalised : words)
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** Cover image for a project card, or a placeholder with the project's initials. */
export function projectCardMedia(project: { title: string; image: string | null }, featured = false): string {
  const classes = `project-card-media${featured ? " project-card-media--featured" : ""}`;
  if (project.image) {
    return `<div class="${classes}" slot="image"><ui-image src="${project.image}" alt="${project.title}" loading="lazy" decoding="async" style="width:100%;height:100%;--ui-image-fit:cover;"></ui-image></div>`;
  }
  return `<div class="${classes} is-empty" slot="image" aria-hidden="true"><span class="project-card-initials">${projectInitials(project.title)}</span></div>`;
}
