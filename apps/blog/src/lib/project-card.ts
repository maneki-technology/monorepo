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

/** `sizes` for project cards: one column below 600px, two columns of a 720px page above (index.html .project-grid). */
export const PROJECT_CARD_SIZES = "(min-width: 600px) 360px, 100vw";

/** `sizes` for the cover at the top of a project page (720px content column). */
export const PROJECT_HERO_SIZES = "(min-width: 760px) 720px, 100vw";

type ProjectCover = { src: string; srcset: string } | null | undefined;

/** `src`, plus `srcset`/`sizes` when the build made resized copies of the cover. */
export function coverImageAttrs(image: string, cover: ProjectCover, sizes: string): string {
  return cover ? `src="${cover.src}" srcset="${cover.srcset}" sizes="${sizes}"` : `src="${image}"`;
}

/** Cover image for a project card, or a placeholder with the project's initials. */
export function projectCardMedia(
  project: { title: string; image: string | null; cover?: ProjectCover },
  featured = false,
): string {
  const classes = `project-card-media${featured ? " project-card-media--featured" : ""}`;
  if (project.image) {
    return `<div class="${classes}" slot="image"><ui-image ${coverImageAttrs(project.image, project.cover, PROJECT_CARD_SIZES)} alt="${project.title}" loading="lazy" decoding="async" style="width:100%;height:100%;--ui-image-fit:cover;"></ui-image></div>`;
  }
  return `<div class="${classes} is-empty" slot="image" aria-hidden="true"><span class="project-card-initials">${projectInitials(project.title)}</span></div>`;
}
