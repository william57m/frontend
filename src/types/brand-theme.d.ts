declare module "*themes/homebear.yaml" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Ambient modules cannot use relative import declarations.
  const themes: { Homebear: import("../data/ws-themes").Theme };
  export default themes;
}
