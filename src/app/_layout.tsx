import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DefaultTheme, ThemeProvider } from 'expo-router';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ToastProvider } from '@/components/toast';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { registerChatChanges } from '@/features/chat/chat-changes';
import { registerChecklistChanges } from '@/features/checklists/checklist-changes';
import { registerCollectionChanges } from '@/features/collections/collection-changes';
import { registerTagChanges } from '@/features/tags/tag-changes';
import { registerNotificationChanges } from '@/features/notifications/notification-changes';
import { ConnectionProvider } from '@/features/connection/connection-provider';
import { registerProjectChanges } from '@/features/projects/project-changes';
import { registerBackgroundUploads } from '@/features/uploads/background-upload-task';
import { useUploadQueue } from '@/features/uploads/use-upload-queue';
import { connectQueryToDevice, queryClient } from '@/lib/query-client';
import { persistOptions } from '@/lib/query-persister';
import { startErrorReporting, wrapRootComponent } from '@/lib/sentry';
import { colors } from '@/theme/tokens';

export { ErrorBoundary } from 'expo-router';

startErrorReporting();

void SplashScreen.preventAutoHideAsync();

// Each feature tells the change queue what to do with its own kind of change.
registerProjectChanges();
registerCollectionChanges();
registerTagChanges();
registerChatChanges();
registerNotificationChanges();
registerChecklistChanges();

const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.brandText,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
  },
};

function RootLayout() {
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  useEffect(() => connectQueryToDevice(), []);

  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <KeyboardProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="dark" />
          <AuthProvider>
            <ConnectionProvider>
              <ToastProvider>
                <AppNavigator />
              </ToastProvider>
            </ConnectionProvider>
          </AuthProvider>
        </ThemeProvider>
      </KeyboardProvider>
    </PersistQueryClientProvider>
  );
}

export default wrapRootComponent(RootLayout);

/** Native form sheets: the platform animates them and keeps them above the keyboard. */
const sheetOptions = {
  presentation: 'formSheet',
  sheetAllowedDetents: 'fitToContents',
  sheetGrabberVisible: true,
  sheetCornerRadius: 16,
} as const;

function AppNavigator() {
  const { status } = useAuth();
  const signedIn = status === 'signed-in';

  useUploadQueue(signedIn);

  useEffect(() => {
    if (signedIn) {
      void registerBackgroundUploads();
    }
  }, [signedIn]);

  if (status === 'loading') return null;

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="uploads" />
        <Stack.Screen name="move-photo" options={sheetOptions} />
        <Stack.Screen name="notifications/index" />
        <Stack.Screen name="notifications/turn-on" options={sheetOptions} />
        <Stack.Screen name="projects/new" />
        <Stack.Screen name="projects/[projectId]/(sections)" />
        <Stack.Screen name="projects/[projectId]/edit" />
        <Stack.Screen name="projects/[projectId]/chat" />
        <Stack.Screen name="projects/[projectId]/collections/[collectionId]" />
        <Stack.Screen name="projects/[projectId]/collections/new" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/collections/add" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/camera-tags" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/tags/index" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/tags/apply" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/checklists/new" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/checklists/[checklistId]/index" />
        <Stack.Screen
          name="projects/[projectId]/checklists/[checklistId]/menu"
          options={sheetOptions}
        />
        <Stack.Screen
          name="projects/[projectId]/checklists/[checklistId]/save-template"
          options={sheetOptions}
        />
        <Stack.Screen
          name="projects/[projectId]/checklists/[checklistId]/items/[itemId]/index"
          options={{ ...sheetOptions, sheetAllowedDetents: [0.9] }}
        />
        <Stack.Screen
          name="projects/[projectId]/checklists/[checklistId]/items/[itemId]/not-applicable"
          options={sheetOptions}
        />
        <Stack.Screen
          name="projects/[projectId]/checklists/[checklistId]/items/[itemId]/photos"
          options={{ presentation: 'fullScreenModal' }}
        />
        <Stack.Screen name="checklist-builder" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="checklist-templates" />
        <Stack.Screen
          name="projects/[projectId]/camera"
          options={{ presentation: 'fullScreenModal', animation: 'fade' }}
        />
        <Stack.Screen
          name="projects/[projectId]/media/[mediaId]/index"
          options={{ presentation: 'fullScreenModal', animation: 'fade' }}
        />
        <Stack.Screen name="projects/[projectId]/media/[mediaId]/actions" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/media/[mediaId]/details" options={sheetOptions} />
        <Stack.Screen name="projects/[projectId]/media/[mediaId]/delete" options={sheetOptions} />
        <Stack.Screen
          name="projects/[projectId]/media/[mediaId]/markup"
          options={{ presentation: 'fullScreenModal', animation: 'fade' }}
        />
      </Stack.Protected>
      <Stack.Protected guard={status === 'access-ended'}>
        <Stack.Screen name="access-ended" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signed-out'}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
