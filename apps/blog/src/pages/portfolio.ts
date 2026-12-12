import { projects } from "virtual:projects";
import type { Route } from "../router.js";

export const portfolioRoute: Route = {
  id: "portfolio",
  meta: {
    title: "Portfolio",
    description: "Selected engineering work across authorization, fintech dashboards, and frontend platforms.",
  },
  render: () => `
    <h1 class="heading-02 mb-2">Portfolio</h1>
    <p class="body-01 text-secondary mb-4">Selected engineering work across authorization, fintech dashboards, and frontend platforms.</p>
    <div class="project-grid reveal-stagger">
      ${projects
        .map(
          (project) => `
        <div class="reveal">
          <ui-card size="m" bordered>
            <div class="project-card-media${project.image ? "" : " is-empty"}" slot="image">
              ${project.image ? `<ui-image src="${project.image}" alt="${project.title}" loading="lazy" decoding="async" style="width:100%;height:100%;--ui-image-fit:cover;"></ui-image>` : ""}
            </div>
            <div class="stack gap-1" style="padding:20px;">
              <a href="/project/${project.slug}" class="project-card-title heading-05">${project.title}</a>
              <p class="body-02 text-secondary">${project.description}</p>
              <div class="tags">
                ${project.tech.map((t) => `<ui-badge size="s" emphasis="subtle">${t}</ui-badge>`).join("")}
              </div>
              <div class="row gap-2 mt-1">
                ${project.url ? `<ui-link size="s" href="${project.url}" external>Live</ui-link>` : ""}
                ${project.repo ? `<ui-link size="s" href="${project.repo}" external>Source</ui-link>` : ""}
              </div>
            </div>
          </ui-card>
        </div>
      `,
        )
        .join("")}
    </div>
  `,
};
