export const typography = {
  // Spec typography scale (13px minimum label floor)
  h1: ["2.5rem", { lineHeight: "2.875rem", letterSpacing: "-0.03em" }], // 40px
  h2: ["1.875rem", { lineHeight: "2.375rem", letterSpacing: "-0.025em" }], // 30px
  h3: ["1.375rem", { lineHeight: "1.875rem", letterSpacing: "-0.015em" }], // 22px
  title: ["1.25rem", { lineHeight: "1.75rem", letterSpacing: "-0.015em" }], // 20px
  body: ["1rem", { lineHeight: "1.5rem" }], // 16px
  caption: ["0.875rem", { lineHeight: "1.25rem" }], // 14px
  tiny: ["0.8125rem", { lineHeight: "1.125rem" }], // 13px

  // Legacy mappings for compatibility (13px floor)
  micro: ["0.8125rem", { lineHeight: "1.125rem" }], // 13px
  xs: ["0.8125rem", { lineHeight: "1.125rem" }], // 13px
  sm: ["0.875rem", { lineHeight: "1.25rem" }], // 14px
  base: ["1rem", { lineHeight: "1.5rem" }], // 16px
  lg: ["1.125rem", { lineHeight: "1.75rem" }], // 18px
  xl: ["1.25rem", { lineHeight: "1.75rem" }], // 20px
  "2xl": ["1.5rem", { lineHeight: "2rem" }], // 24px
  "3xl": ["1.875rem", { lineHeight: "2.25rem" }], // 30px
  "4xl": ["2.25rem", { lineHeight: "2.5rem" }], // 36px
  "5xl": ["3rem", { lineHeight: "1" }], // 48px
  "6xl": ["var(--text-6xl, 3.75rem)", { lineHeight: "1" }], // 60px
} as const;
