import * as Sentry from '@sentry/react-native';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

/**
 * Crash and error reporting. Builds report to the environment their EAS profile names
 * (development, preview or production). Local development sends nothing unless
 * EXPO_PUBLIC_SENTRY_DEV=1 is set, so testing on your own phone stays out of Sentry.
 */
export function startErrorReporting(): void {
  Sentry.init({
    dsn,
    enabled: Boolean(dsn) && (!__DEV__ || process.env.EXPO_PUBLIC_SENTRY_DEV === '1'),
    environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT ?? 'development',
    // No IP address, route values or request details; the member is tagged by id only.
    sendDefaultPii: false,
    // Light navigation tracing: one screen change in ten, with route names like /projects/[projectId].
    tracesSampleRate: 0.1,
    integrations: [Sentry.expoRouterIntegration()],
  });
}

/** Tags reports with the signed-in member's id only: never a name, email or workspace. */
export function setReportingMember(publicId: string | null): void {
  Sentry.setUser(publicId ? { id: publicId } : null);
}

export const wrapRootComponent = Sentry.wrap;
