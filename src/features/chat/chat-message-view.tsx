import { Fragment } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { IMessage } from 'react-native-gifted-chat';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, layout, spacing } from '@/theme/tokens';

import type { ChatAttachment, ChatReference } from './chat';
import type { ShownChatMessage } from './pending-chat';

/** A message in the form react-native-gifted-chat lists, carrying the JobLens message. */
export type ChatItem = IMessage & { message: ShownChatMessage };

/** The photos sent in a message that haven't reached JobLens: uploading, or failed on this phone. */
export type MessagePhotoState = { uploading: number; failed: string[] };

type ChatMessageViewProps = {
  message: ShownChatMessage;
  photos: MessagePhotoState;
  onLongPress: () => void;
  onRetryPhotos: (captureIds: string[]) => void;
  onRemovePhoto: (captureId: string) => void;
};

/**
 * One message, matching the web chat: teammates' messages on the left with their
 * initials, name and time; the member's own on the right in a gray bubble. Replies,
 * photos and linked items show inside the message. Press and hold opens its actions.
 */
export function ChatMessageView({
  message,
  photos,
  onLongPress,
  onRetryPhotos,
  onRemovePhoto,
}: ChatMessageViewProps) {
  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const content = (
    <>
      <ReplyQuote message={message} />
      {message.body ? <MessageBody message={message} /> : null}
    </>
  );

  return (
    <Pressable
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityHint="Press and hold for reply, copy, edit and delete"
      style={[
        styles.row,
        message.own ? styles.ownRow : null,
        message.waiting ? styles.waiting : null,
      ]}
    >
      {message.own ? (
        <View style={styles.own}>
          <AppText variant="micro" muted>
            {message.waiting ? '' : time}
            {message.editedAt ? ' · Edited' : ''}
          </AppText>
          {message.body || message.replyTo ? <View style={styles.bubble}>{content}</View> : null}
          <Attachments message={message} />
          <References references={message.references} />
          <Status
            message={message}
            photos={photos}
            onRetry={onRetryPhotos}
            onRemove={onRemovePhoto}
          />
        </View>
      ) : (
        <>
          <View style={styles.avatar}>
            <AppText variant="micro" style={styles.initials}>
              {initials(message.author?.name ?? 'Former member')}
            </AppText>
          </View>
          <View style={styles.other}>
            <AppText variant="label">
              {message.author?.name ?? 'Former member'}
              <AppText variant="micro" muted>
                {`  ${time}${message.editedAt ? ' · Edited' : ''}`}
              </AppText>
            </AppText>
            {content}
            <Attachments message={message} />
            <References references={message.references} />
            {message.pendingAttachments > 0 ? (
              <AppText variant="micro" muted>
                {plural(message.pendingAttachments, 'photo')} uploading
              </AppText>
            ) : null}
          </View>
        </>
      )}
    </Pressable>
  );
}

function ReplyQuote({ message }: { message: ShownChatMessage }) {
  const reply = message.replyTo;
  if (!reply) return null;

  return (
    <View style={styles.quote}>
      <Icon name="reply" size={12} color={colors.muted} style={styles.quoteIcon} />
      <AppText variant="micro" muted numberOfLines={2} style={styles.quoteText}>
        {reply.deleted ? (
          'Original message was deleted'
        ) : (
          <>
            <AppText variant="micro" style={styles.quoteAuthor}>
              {reply.authorName ?? 'Former member'}
            </AppText>{' '}
            {reply.excerpt}
          </>
        )}
      </AppText>
    </View>
  );
}

/** The text with @mentions in blue, as on the web. */
function MessageBody({ message }: { message: ShownChatMessage }) {
  const names = [
    ...message.mentions.map((person) => person.name),
    ...(message.mentionsEveryone ? ['everyone', 'all'] : []),
  ];
  const body = message.body ?? '';
  if (names.length === 0) return <AppText selectable={false}>{body}</AppText>;

  const pattern = new RegExp(
    `(@(?:${names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))`,
    'g',
  );

  return (
    <AppText>
      {body.split(pattern).map((part, index) =>
        index % 2 === 1 ? (
          <AppText key={index} style={styles.mention}>
            {part}
          </AppText>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </AppText>
  );
}

/** Photos sent with the message, then photos linked from Media (shown as the photo, not a card). */
function Attachments({ message }: { message: ShownChatMessage }) {
  const photos = [...message.attachments, ...linkedPhotos(message.references)];
  if (photos.length === 0) return null;

  return (
    <View style={[styles.photos, message.own ? styles.photosOwn : null]}>
      {photos.map((photo) =>
        photo.thumbnail_url ? (
          <Image
            key={photo.public_id}
            source={{ uri: photo.thumbnail_url }}
            style={styles.photo}
            accessibilityLabel={photo.kind === 'video' ? 'Video' : 'Photo'}
          />
        ) : (
          <View key={photo.public_id} style={[styles.photo, styles.photoMissing]}>
            <Icon
              name={photo.kind === 'video' ? 'video' : 'image'}
              size={20}
              color={colors.muted}
            />
          </View>
        ),
      )}
    </View>
  );
}

const referenceIcons: Record<string, IconName> = {
  checklist: 'clipboard-check',
  checklist_item: 'file-check',
  collection: 'folder',
  media: 'image',
};

function linkedPhotos(references: ChatReference[]): ChatAttachment[] {
  return references.flatMap((reference) =>
    reference.available && reference.type === 'media' && reference.media ? [reference.media] : [],
  );
}

/** Linked checklists, collections and checklist items as cards. Linked photos show with the photos. */
function References({ references: all }: { references: ChatReference[] }) {
  const references = all.filter(
    (reference) => !(reference.available && reference.type === 'media' && reference.media),
  );
  if (references.length === 0) return null;

  return (
    <View style={styles.references}>
      {references.map((reference, index) => (
        <View key={index} style={styles.reference}>
          <View style={styles.referenceIcon}>
            <Icon
              name={referenceIcons[reference.type] ?? 'folder-open'}
              size={18}
              color={colors.secondary}
            />
          </View>
          <View style={styles.referenceText}>
            {reference.available ? (
              <>
                <AppText variant="label" numberOfLines={1}>
                  {reference.name ??
                    reference.title ??
                    (reference.type === 'media' ? 'Photo' : 'Item')}
                </AppText>
                <AppText variant="micro" muted numberOfLines={1}>
                  {referenceDetail(reference)}
                </AppText>
              </>
            ) : (
              <AppText variant="caption" muted>
                Item no longer available
              </AppText>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

function referenceDetail(reference: Extract<ChatReference, { available: true }>): string {
  switch (reference.type) {
    case 'checklist':
      return `${reference.completed ?? 0} of ${reference.total ?? 0} done`;
    case 'collection':
      return plural(reference.count ?? 0, 'photo');
    case 'checklist_item':
      return reference.checklistName ?? 'Checklist item';
    default:
      return 'Photo';
  }
}

/** Under the member's own message: waiting to send, refused, or photos still on the phone. */
function Status({
  message,
  photos,
  onRetry,
  onRemove,
}: {
  message: ShownChatMessage;
  photos: MessagePhotoState;
  onRetry: (captureIds: string[]) => void;
  onRemove: (captureId: string) => void;
}) {
  if (message.waiting?.failed) {
    return (
      <View style={styles.status}>
        <Icon name="circle-alert" size={14} color={colors.danger} />
        <AppText variant="micro" style={styles.danger}>
          Not sent. Press and hold to retry or delete.
        </AppText>
      </View>
    );
  }
  if (message.waiting) {
    return (
      <View style={styles.status}>
        <Icon name="clock" size={14} color={colors.muted} />
        <AppText variant="micro" muted>
          Waiting to send
        </AppText>
      </View>
    );
  }
  if (photos.failed.length > 0) {
    return (
      <View style={styles.status}>
        <Icon name="circle-alert" size={14} color={colors.danger} />
        <AppText variant="micro" style={styles.danger}>
          {plural(photos.failed.length, 'photo')} did not upload
        </AppText>
        <Pressable onPress={() => onRetry(photos.failed)} hitSlop={8} accessibilityRole="button">
          <AppText variant="micro" style={styles.link}>
            Retry
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => photos.failed.forEach(onRemove)}
          hitSlop={8}
          accessibilityRole="button"
        >
          <AppText variant="micro" style={styles.link}>
            Remove
          </AppText>
        </Pressable>
      </View>
    );
  }
  if (photos.uploading > 0 || message.pendingAttachments > 0) {
    return (
      <AppText variant="micro" muted>
        {plural(Math.max(photos.uploading, message.pendingAttachments), 'photo')} uploading
      </AppText>
    );
  }

  return null;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md - 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm - 1,
  },
  ownRow: { justifyContent: 'flex-end' },
  waiting: { opacity: 0.75 },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: colors.secondary, fontWeight: '600' },
  other: { flex: 1, minWidth: 0, gap: 2 },
  own: { alignItems: 'flex-end', gap: 3, maxWidth: '85%' },
  bubble: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  quote: {
    flexDirection: 'row',
    gap: 5,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    paddingLeft: spacing.sm,
    marginVertical: 2,
  },
  quoteIcon: { marginTop: 3 },
  quoteText: { flexShrink: 1 },
  quoteAuthor: { color: colors.secondary, fontWeight: '600' },
  mention: {
    color: colors.infoText,
    backgroundColor: colors.infoSoft,
    fontWeight: '500',
  },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.xs },
  photosOwn: { justifyContent: 'flex-end' },
  photo: { width: 84, height: 84, borderRadius: layout.radius, backgroundColor: colors.surface },
  photoMissing: { alignItems: 'center', justifyContent: 'center' },
  references: { gap: spacing.xs, marginTop: spacing.xs },
  reference: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
    padding: spacing.sm,
    width: 250,
    maxWidth: '100%',
  },
  referenceIcon: {
    width: 40,
    height: 40,
    borderRadius: 6,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  referenceText: { flex: 1, minWidth: 0 },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm - 2 },
  danger: { color: colors.danger },
  link: { color: colors.secondary, textDecorationLine: 'underline' },
});
