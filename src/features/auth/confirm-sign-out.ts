import { Alert } from 'react-native';

import { pendingCount } from '@/features/uploads/captures';

/**
 * Ask before signing out. With photos or changes not yet on JobLens, keeping them is the
 * first choice: they upload the next time this same account signs in on this phone.
 */
export async function confirmSignOut(
  signOut: (options: { keepPhotos: boolean }) => Promise<void>,
): Promise<void> {
  const waiting = await pendingCount();

  if (waiting === 0) {
    Alert.alert('Sign out?', 'You will need a connection to sign in again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut({ keepPhotos: true }) },
    ]);

    return;
  }

  const photos = waiting === 1 ? '1 photo hasn’t' : `${waiting} photos haven’t`;
  Alert.alert(
    'Sign out?',
    `${photos} uploaded yet. Keep them on this phone and they upload the next time you sign in.`,
    [
      { text: 'Keep photos and sign out', onPress: () => void signOut({ keepPhotos: true }) },
      {
        text: 'Delete photos and sign out',
        style: 'destructive',
        onPress: () => void signOut({ keepPhotos: false }),
      },
      { text: 'Cancel', style: 'cancel' },
    ],
  );
}
