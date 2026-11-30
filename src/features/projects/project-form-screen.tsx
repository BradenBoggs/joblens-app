import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FormTextField } from '@/components/form-text-field';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { useAuth } from '@/features/auth/auth-provider';
import type { CustomerFields, LocationFields, ProjectFields } from '@/features/sync/change-plan';
import { colors, spacing } from '@/theme/tokens';

import {
  type ProjectFormResult,
  projectFormSchema,
  type ProjectFormValues,
} from './project-form-schema';
import type { ProjectDetails } from './projects';
import { createProject, updateProject } from './project-changes';

type ProjectFormScreenProps = {
  /** The project being edited; leave out to create a new one. */
  project?: ProjectDetails;
};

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
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues, unknown, ProjectFormResult>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: initialValues(project),
    mode: 'onTouched',
  });

  const save = handleSubmit(async (values) => {
    try {
      const fields = projectFields(values, project?.location ?? null);
      if (editing) {
        await updateProject(project.public_id, fields);
        router.back();
      } else {
        const phoneId = await createProject(
          fields,
          customerFields(values),
          member?.user.name ?? null,
        );
        router.replace({ pathname: '/projects/[projectId]', params: { projectId: phoneId } });
      }
    } catch {
      setError('root', { message: 'This could not be saved on the phone. Try again.' });
    }
  });

  return (
    <AppShell
      topBar={
        <PageTopBar
          title={editing ? 'Edit details' : 'New project'}
          subtitle={editing ? project.name : null}
        />
      }
    >
      <FormTextField
        control={control}
        name="name"
        label="Project name"
        placeholder="Miller kitchen remodel"
        maxLength={255}
        autoFocus={!editing}
      />

      <View style={styles.group}>
        <AppText variant="label" muted accessibilityRole="header">
          Address
        </AppText>
        <FormTextField
          control={control}
          name="street"
          label="Street"
          optional
          placeholder="412 Pine Ave"
          maxLength={255}
          autoComplete="street-address"
          textContentType="streetAddressLine1"
        />
        <FormTextField
          control={control}
          name="city"
          label="City"
          optional
          maxLength={120}
          autoComplete="postal-address-locality"
          textContentType="addressCity"
        />
        <View style={styles.row}>
          <View style={styles.cell}>
            <FormTextField
              control={control}
              name="region"
              label="State"
              optional
              placeholder="AL"
              autoCapitalize="characters"
              maxLength={120}
              autoComplete="postal-address-region"
              textContentType="addressState"
            />
          </View>
          <View style={styles.cell}>
            <FormTextField
              control={control}
              name="postalCode"
              label="ZIP"
              optional
              keyboardType="number-pad"
              maxLength={32}
              autoComplete="postal-code"
              textContentType="postalCode"
            />
          </View>
        </View>
      </View>

      <FormTextField
        control={control}
        name="description"
        label="Description"
        optional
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
          <FormTextField
            control={control}
            name="customerName"
            label="Name"
            optional
            maxLength={255}
            autoComplete="name"
            textContentType="name"
          />
          <FormTextField
            control={control}
            name="customerPhone"
            label="Phone"
            optional
            keyboardType="phone-pad"
            maxLength={50}
            autoComplete="tel"
            textContentType="telephoneNumber"
          />
          <FormTextField
            control={control}
            name="customerEmail"
            label="Email"
            optional
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={254}
            autoComplete="email"
            textContentType="emailAddress"
          />
        </View>
      )}

      {errors.root ? (
        <AppText variant="caption" accessibilityLiveRegion="polite" style={styles.error}>
          {errors.root.message}
        </AppText>
      ) : null}

      <View style={styles.actions}>
        <Button
          label={editing ? 'Save changes' : 'Create project'}
          onPress={() => void save()}
          busy={isSubmitting}
        />
        <AppText variant="caption" muted style={styles.centered}>
          Saves on this phone right away and syncs when you have signal.
        </AppText>
      </View>
    </AppShell>
  );
}

function initialValues(project?: ProjectDetails): ProjectFormValues {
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

/** The schema has already trimmed every field; an empty one is saved as no value. */
function text(value: string): string | null {
  return value === '' ? null : value;
}

function projectFields(draft: ProjectFormResult, current: LocationFields | null): ProjectFields {
  return {
    name: draft.name,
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

function customerFields(draft: ProjectFormResult): CustomerFields | null {
  const name = text(draft.customerName);

  return name ? { name, phone: text(draft.customerPhone), email: text(draft.customerEmail) } : null;
}

const styles = StyleSheet.create({
  group: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  cell: { flex: 1 },
  actions: { gap: spacing.sm },
  centered: { textAlign: 'center' },
  error: { color: colors.danger },
});
