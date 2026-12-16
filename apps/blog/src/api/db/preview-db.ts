/** Database a PR preview deploy points the API at (its own copy). Always null in git and in production. */
export const previewDb: { url: string; authToken: string } | null = null;
