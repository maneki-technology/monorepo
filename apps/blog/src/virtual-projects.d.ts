declare module "virtual:projects" {
  interface ProjectData {
    slug: string;
    title: string;
    description: string;
    content: string;
    tech: string[];
    url: string | null;
    repo: string | null;
    image: string | null;
    pinned: boolean;
    sortOrder: number;
    /** Resized WebP copies of `image`, or null when the build couldn't make them. */
    cover: { src: string; srcset: string } | null;
  }
  export const projects: ProjectData[];
  export const pinnedProjects: ProjectData[];
}
