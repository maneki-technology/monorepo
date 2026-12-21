/** Registers a custom element unless the tag is already defined, so loading a module twice does not throw. */
export function defineCustomElement(name: string, constructor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, constructor);
}
