// Sentry's Metro setup gives each bundle a debug id so uploaded source maps match crashes,
// and reports errors caught by Expo Router's ErrorBoundary.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname, {
  autoWrapExpoRouterErrorBoundary: true,
});
