import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { TextField } from '@/components/text-field';
import { useAuth } from '@/features/auth/auth-provider';
import type { CustomerFields, LocationFields, ProjectFields } from '@/features/sync/change-plan';
import { colors, spacing } from '@/theme/tokens';

import type { ProjectDetails } from './project-cache';
import { createProject, updateProject } from './project-changes';

type ProjectFormScreenProps = {
  /** The project being edited; leave out to create a new one. */
  project?: ProjectDetails;
};

type Draft = {
  name: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
  description: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * New project and Edit details. Saving never waits for the network: the project
 * is saved on this phone and sent to JobLens by the queue of changes, so the same
 * form works on site with no signal. The server's rules still decide; a change it
 * refuses shows on Photo uploads with the reason.
 */
export function ProjectFormScreen({ project }: ProjectFormScreenProps) {
  const router = useRouter();
  const { member } = useAuth();
  const editing = project !== undefined;
  const [draft, setDraft] = useState<Draft>(() => initialDraft(project));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: keyof Draft) => (value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));
  const nameMissing = draft.name.trim() === '';
  const emailInvalid = draft.customerEmail.trim() !== '' && !EMAIL.test(draft.customerEmail.trim());
  const customerIncomplete =
    !draft.customerName.trim() && Boolean(draft.customerPhone.trim() || draft.customerEmail.trim());

  const save = async () => {
    if (nameMissing || emailInvalid || customerIncomplete) return;
    setBusy(true);
    setError(null);
    try {
      const fields = projectFields(draft, project?.location ?? null);
      if (editing) {
        await updateProject(project, fields);
        router.back();
      } else {
        const phoneId = await createProject(
          fields,
          customerFields(draft),
          member?.user.name ?? null,
        );
        router.replace({ pathname: '/projects/[projectId]', params: { projectId: phoneId } });
      }
    } catch {
      setError('This could not be saved on the phone. Try again.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AppShell
        topBar={
          <PageTopBar
            title={editing ? 'Edit details' : 'New project'}
            subtitle={editing ? project.name : null}
          />
        }
      >
        <TextField
          label="Project name"
          value={draft.name}
          onChangeText={set('name')}
          placeholder="Miller kitchen remodel"
          maxLength={255}
          autoFocus={!editing}
          returnKeyType="next"
        />

        <View style={styles.group}>
          <AppText variant="label" muted accessibilityRole="header">
            Address
          </AppText>
          <TextField
            label="Street"
            optional
            value={draft.street}
            onChangeText={set('street')}
            placeholder="412 Pine Ave"
            maxLength={255}
            autoComplete="street-address"
            textContentType="streetAddressLine1"
          />
          <TextField
            label="City"
            optional
            value={draft.city}
            onChangeText={set('city')}
            maxLength={120}
            textContentType="addressCity"
          />
          <View style={styles.row}>
            <View style={styles.cell}>
              <TextField
                label="State"
                optional
                value={draft.region}
                onChangeText={set('region')}
                placeholder="AL"
                autoCapitalize="characters"
                maxLength={120}
                textContentType="addressState"
              />
            </View>
            <View style={styles.cell}>
              <TextField
                label="ZIP"
                optional
                value={draft.postalCode}
                onChangeText={set('postalCode')}
                keyboardType="number-pad"
                maxLength={32}
                textContentType="postalCode"
              />
            </View>
          </View>
        </View>

        <TextField
          label="Description"
          optional
          value={draft.description}
          onChangeText={set('description')}
          placeholder="What the job is about"
          multiline
          maxLength={5000}
        />

        {editing ? (
          <AppText variant="caption" muted>
            Contacts and links are edited in JobLens on the web.
          </AppText>
        ) : (
          <View style={styles.group}>
            <AppText variant="label" muted accessibilityRole="header">
              Customer
            </AppText>
            <TextField
              label="Name"
              optional
              value={draft.customerName}
              onChangeText={set('customerName')}
              maxLength={255}
              textContentType="name"
              error={
                customerIncomplete
                  ? 'Add the customer’s name, or leave phone and email empty.'
                  : null
              }
            />
            <TextField
              label="Phone"
              optional
              value={draft.customerPhone}
              onChangeText={set('customerPhone')}
              keyboardType="phone-pad"
              maxLength={50}
              textContentType="telephoneNumber"
            />
            <TextField
              label="Email"
              optional
              value={draft.customerEmail}
              onChangeText={set('customerEmail')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={254}
              textContentType="emailAddress"
              error={emailInvalid ? 'Enter an email address like name@company.com.' : null}
            />
          </View>
        )}

        {error ? (
          <AppText variant="caption" accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </AppText>
        ) : null}

        <View style={styles.actions}>
          <Button
            label={editing ? 'Save changes' : 'Create project'}
            onPress={() => void save()}
            disabled={nameMissing || emailInvalid || customerIncomplete}
            busy={busy}
          />
          <AppText variant="caption" muted style={styles.centered}>
            Saves on this phone right away and syncs when you have signal.
          </AppText>
        </View>
      </AppShell>
    </KeyboardAvoidingView>
  );
}

function initialDraft(project?: ProjectDetails): Draft {
  const location = project?.location;
  // A project saved before addresses had parts only has the one-line address; start from that.
  const street = location?.address_line_1 ?? (location?.city ? '' : (project?.address ?? ''));

  return {
    name: project?.name ?? '',
    street,
    city: location?.city ?? '',
    region: location?.region ?? '',
    postalCode: location?.postal_code ?? '',
    description: project?.description ?? '',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
  };
}

function text(value: string): string | null {
  const trimmed = value.trim();

  return trimmed === '' ? null : trimmed;
}

function projectFields(draft: Draft, current: LocationFields | null): ProjectFields {
  return {
    name: draft.name.trim(),
    description: text(draft.description),
    location: {
      address_line_1: text(draft.street),
      // The phone has no field for a second line; keep the one already saved.
      address_line_2: current?.address_line_2 ?? null,
      city: text(draft.city),
      region: text(draft.region),
      postal_code: text(draft.postalCode),
      // The app launches in the USA only (Braden, November 7, 2026).
      country_code: current?.country_code ?? 'US',
    },
  };
}

function customerFields(draft: Draft): CustomerFields | null {
  const name = text(draft.customerName);

  return name ? { name, phone: text(draft.customerPhone), email: text(draft.customerEmail) } : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  cell: { flex: 1 },
  actions: { gap: spacing.sm },
  centered: { textAlign: 'center' },
  error: { color: colors.danger },
});
