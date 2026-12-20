/** CSS files imported as text with Vite's `?inline`, for Lit's `unsafeCSS`. */
declare module "*.css?inline" {
  const css: string;
  export default css;
}
