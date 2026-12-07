import { LIGHT_THEME, RADII, SPACING } from '@momentum/shared';

export function App() {
  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: LIGHT_THEME.colors.background,
        color: LIGHT_THEME.colors.textPrimary,
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        padding: SPACING.xl,
      }}
    >
      <section
        style={{
          maxWidth: 720,
          margin: '0 auto',
          backgroundColor: LIGHT_THEME.colors.surface,
          border: `1px solid ${LIGHT_THEME.colors.border}`,
          borderRadius: RADII.cardLarge,
          padding: SPACING.lg,
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: 12,
            letterSpacing: 1.2,
            textTransform: 'uppercase',
            color: LIGHT_THEME.colors.accent,
            fontWeight: 600,
          }}
        >
          MOMENTUM Operations
        </p>
        <h1 style={{ marginTop: SPACING.sm, marginBottom: SPACING.sm }}>Admin Portal</h1>
        <p style={{ margin: 0, color: LIGHT_THEME.colors.textSecondary, lineHeight: 1.5 }}>
          Operational monitoring, audit log review, and user support workflows are scheduled for
          Milestone 5. Workspace typechecks and shared design tokens are connected.
        </p>
      </section>
    </main>
  );
}

