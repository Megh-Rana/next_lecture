/**
 * NextLecture Design System
 * Premium dark theme with glassmorphism, vibrant accent colors,
 * and subject-specific color coding.
 */

export const Colors = {
  // ─── Base ────────────────────────────────────────────────────────
  background: "#0A0E1A",
  surface: "#111827",
  surfaceElevated: "#1A2235",
  surfaceGlass: "rgba(26, 34, 53, 0.7)",
  card: "#151D2E",
  cardBorder: "rgba(255, 255, 255, 0.06)",

  // ─── Text ────────────────────────────────────────────────────────
  textPrimary: "#F1F5F9",
  textSecondary: "#94A3B8",
  textMuted: "#64748B",
  textInverse: "#0F172A",

  // ─── Accents ─────────────────────────────────────────────────────
  primary: "#6366F1", // Indigo
  primaryLight: "#818CF8",
  primaryDark: "#4338CA",
  secondary: "#06B6D4", // Cyan
  secondaryLight: "#22D3EE",
  success: "#10B981",
  warning: "#F59E0B",
  error: "#EF4444",

  // ─── Gradients (as arrays for LinearGradient) ────────────────────
  gradientPrimary: ["#6366F1", "#8B5CF6"] as const,
  gradientHeader: ["#0F172A", "#1E293B"] as const,
  gradientCard: ["rgba(99, 102, 241, 0.08)", "rgba(139, 92, 246, 0.04)"] as const,
  gradientHero: ["#1E1B4B", "#312E81", "#1E293B"] as const,

  // ─── Subject Colors ─────────────────────────────────────────────
  // Each subject gets a unique vibrant color for quick recognition
  subjects: {
    FCN: "#3B82F6",     // Blue
    FDSA: "#10B981",    // Emerald
    Maths: "#F59E0B",   // Amber
    WDF: "#8B5CF6",     // Violet
    OOP: "#EC4899",     // Pink
    HS: "#06B6D4",      // Cyan
    "UE-1": "#F97316",  // Orange
    default: "#6366F1", // Indigo fallback
  } as Record<string, string>,

  // ─── Breaks ──────────────────────────────────────────────────────
  lunch: "#374151",
  break: "#1F2937",
  free: "#111827",

  // ─── Status ──────────────────────────────────────────────────────
  now: "#10B981",
  nowGlow: "rgba(16, 185, 129, 0.3)",
  upcoming: "#6366F1",
  past: "#374151",
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 999,
} as const;

export const Typography = {
  hero: {
    fontSize: 32,
    fontWeight: "800" as const,
    letterSpacing: -0.5,
    lineHeight: 40,
  },
  h1: {
    fontSize: 24,
    fontWeight: "700" as const,
    letterSpacing: -0.3,
    lineHeight: 32,
  },
  h2: {
    fontSize: 20,
    fontWeight: "600" as const,
    letterSpacing: -0.2,
    lineHeight: 28,
  },
  h3: {
    fontSize: 16,
    fontWeight: "600" as const,
    letterSpacing: 0,
    lineHeight: 24,
  },
  body: {
    fontSize: 14,
    fontWeight: "400" as const,
    letterSpacing: 0.1,
    lineHeight: 20,
  },
  bodyBold: {
    fontSize: 14,
    fontWeight: "600" as const,
    letterSpacing: 0.1,
    lineHeight: 20,
  },
  caption: {
    fontSize: 12,
    fontWeight: "500" as const,
    letterSpacing: 0.2,
    lineHeight: 16,
  },
  tiny: {
    fontSize: 10,
    fontWeight: "500" as const,
    letterSpacing: 0.3,
    lineHeight: 14,
  },
  mono: {
    fontSize: 13,
    fontWeight: "500" as const,
    fontFamily: "monospace",
    letterSpacing: 0.5,
    lineHeight: 18,
  },
} as const;

export const Shadows = {
  sm: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  lg: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  glow: (color: string) => ({
    shadowColor: color,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  }),
} as const;

/**
 * Get the accent color for a subject short name.
 */
export function getSubjectColor(shortName: string): string {
  return Colors.subjects[shortName] || Colors.subjects.default;
}

/**
 * Generate a semi-transparent version of a color.
 */
export function withOpacity(hexColor: string, opacity: number): string {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}
