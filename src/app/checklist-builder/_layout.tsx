import { Stack } from 'expo-router';

import { BuilderProvider } from '@/features/checklists/builder-state';
import { colors } from '@/theme/tokens';

/**
 * The checklist and template builder has its own small stack, so its Edit item sheet
 * shares the draft with the builder page and nothing else does.
 */
export default function ChecklistBuilderLayout() {
  return (
    <BuilderProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen
          name="item"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: 'fitToContents',
            sheetGrabberVisible: true,
            sheetCornerRadius: 16,
          }}
        />
      </Stack>
    </BuilderProvider>
  );
}
