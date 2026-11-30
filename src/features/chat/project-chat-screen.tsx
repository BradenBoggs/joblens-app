import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useIsFocused } from 'expo-router';
import { type ComponentRef, type RefObject, useCallback, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { GiftedChat, type InputToolbarProps, useChatContext } from 'react-native-gifted-chat';
import { useKeyboardState } from 'react-native-keyboard-controller';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { SkeletonRows } from '@/components/skeleton';
import { useToast } from '@/components/toast';
import { ProjectShell } from '@/features/projects/project-shell';
import { useCurrentProject } from '@/features/projects/project-context';
import { discardChange, retryChange } from '@/features/sync/changes';
import { deleteCapture } from '@/features/uploads/captures';
import { retryCapture } from '@/features/uploads/upload-queue';
import { colors, layout, spacing, typography } from '@/theme/tokens';

import { type ChatMember, releaseChatUpload } from './chat';
import { deleteChatMessage, editChatMessage, sendChatMessage } from './chat-changes';
import { type ChatItem, ChatMessageView } from './chat-message-view';
import type { ShownChatMessage } from './pending-chat';
import { useProjectChat } from './use-project-chat';

/** The most photos one message carries, as on the web. */
const MAX_PHOTOS = 10;
const EVERYONE: ChatMember = { id: 'everyone', name: 'everyone' };

/**
 * The project's team chat, the same conversation as on the web. Messages written
 * with no signal show at once and send in order when it returns. The project bar
 * hides while the keyboard is up, so the message box sits right above it.
 */
export function ProjectChatScreen() {
  const { project, projectId } = useCurrentProject();
  const focused = useIsFocused();
  const chat = useProjectChat(projectId, focused);
  const toast = useToast();
  const keyboardOpen = useKeyboardState((state) => state.isVisible);

  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [replyTo, setReplyTo] = useState<ShownChatMessage | null>(null);
  const [editing, setEditing] = useState<ShownChatMessage | null>(null);
  const [mentioned, setMentioned] = useState<ChatMember[]>([]);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // Gifted Chat lists newest first.
  const items = useMemo<ChatItem[]>(
    () =>
      (chat.messages ?? [])
        .map((message) => ({
          _id: message.id,
          text: message.body ?? '',
          createdAt: new Date(message.createdAt),
          user: {
            _id: message.own ? 'me' : (message.author?.id ?? 'former'),
            name: message.author?.name,
          },
          pending: Boolean(message.waiting),
          message,
        }))
        .reverse(),
    [chat.messages],
  );

  // "@" at the end of the text opens the member list.
  const mentionQuery = /(?:^|\s)@([\w.'-]*)$/.exec(text)?.[1] ?? null;
  const mentionChoices =
    mentionQuery === null
      ? []
      : [...chat.members, EVERYONE]
          .filter((member) => member.name.toLowerCase().includes(mentionQuery.toLowerCase()))
          .slice(0, 5);

  const pickMention = (member: ChatMember) => {
    setText((current) => current.replace(/@([\w.'-]*)$/, `@${member.name} `));
    if (member.id !== EVERYONE.id) {
      setMentioned((current) => [...current.filter((item) => item.id !== member.id), member]);
    }
  };

  const reset = () => {
    setText('');
    setPhotos([]);
    setReplyTo(null);
    setEditing(null);
    setMentioned([]);
  };

  const send = useCallback(async () => {
    if (!project) return;
    const body = text.trim();
    if (!body && photos.length === 0) return;
    // Only people whose @name is still in the text are mentioned.
    const mentions = mentioned
      .filter((member) => body.includes(`@${member.name}`))
      .map((m) => m.id);

    try {
      if (editing) {
        await editChatMessage(projectId, editing.id, body, mentions);
      } else {
        await sendChatMessage(project, {
          body,
          mentions,
          replyTo: replyTo
            ? { id: replyTo.id, body: replyTo.body, authorName: replyTo.author?.name ?? null }
            : null,
          photos,
        });
      }
      reset();
    } catch {
      toast({ title: "The message couldn't be saved.", message: 'Try sending it again.' });
    }
  }, [editing, mentioned, photos, project, projectId, replyTo, text, toast]);

  const addPhotos = async (source: 'library' | 'camera') => {
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      toast({ title: `Up to ${MAX_PHOTOS} photos per message.` });

      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 1,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    };
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        toast({
          title: 'Camera access is off.',
          message: 'Turn it on in Settings to take photos.',
        });

        return;
      }
    }
    const picked =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync({
            ...options,
            allowsMultipleSelection: true,
            selectionLimit: room,
            orderedSelection: true,
          });
    if (!picked.canceled)
      setPhotos((current) => [...current, ...picked.assets].slice(0, MAX_PHOTOS));
  };

  const startEdit = (message: ShownChatMessage) => {
    setReplyTo(null);
    setPhotos([]);
    setEditing(message);
    setText(message.body ?? '');
    setMentioned(message.mentions);
    input.current?.focus();
  };

  const removeFailedPhoto = async (message: ShownChatMessage, captureId: string) => {
    try {
      await releaseChatUpload(projectId, message.id);
      await deleteCapture(captureId);
    } catch {
      toast({
        title: "The photo couldn't be removed.",
        message: 'Try again when you have signal.',
      });
    }
  };

  if (chat.messages === undefined) {
    return (
      <ProjectShell section="Chat" skeleton={<SkeletonRows count={6} icon />} pushed>
        <SkeletonRows count={6} icon />
      </ProjectShell>
    );
  }

  if (chat.messages === null) {
    return (
      <ProjectShell section="Chat" skeleton={<SkeletonRows count={6} icon />} pushed>
        <EmptyState
          icon="cloud-off"
          title="Chat isn't on this phone yet"
          description={chat.notice ?? 'Open it once with signal to read and send messages here.'}
        />
      </ProjectShell>
    );
  }

  return (
    <ProjectShell
      section="Chat"
      skeleton={<SkeletonRows count={6} icon />}
      scroll={false}
      pushed
      // With the keyboard up the chat box sits on it, so the home bar's space isn't added below.
      bottomBar={keyboardOpen ? <></> : undefined}
    >
      <GiftedChat<ChatItem>
        messages={items}
        user={{ _id: 'me' }}
        disableKeyboardProvider
        isUserAvatarVisible={false}
        isUsernameVisible={false}
        isDayAnimationEnabled={false}
        isScrollToBottomEnabled
        scrollToBottomComponent={() => <NewMessagesPill messages={chat.messages ?? []} />}
        loadEarlierMessagesProps={{
          isAvailable: chat.hasEarlier,
          isInfiniteScrollEnabled: true,
          isLoading: chat.loadingEarlier,
          onPress: chat.loadEarlier,
        }}
        renderAvatar={null}
        renderTime={() => null}
        renderDay={({ createdAt }) => <DayDivider date={createdAt} />}
        renderMessage={({ currentMessage }) =>
          currentMessage ? (
            <MessageRow
              message={currentMessage.message}
              photos={chat.photosFor(currentMessage.message)}
              onReply={() => {
                setEditing(null);
                setReplyTo(currentMessage.message);
                input.current?.focus();
              }}
              onEdit={() => startEdit(currentMessage.message)}
              onRetryPhotos={(ids) => ids.forEach((id) => void retryCapture(id))}
              onRemovePhoto={(id) => void removeFailedPhoto(currentMessage.message, id)}
            />
          ) : (
            <></>
          )
        }
        renderChatEmpty={() => (
          <View style={styles.empty}>
            <EmptyState
              icon="messages-square"
              title="No messages yet"
              description="Start the conversation with your team. Everyone on this project can read and reply."
            />
          </View>
        )}
        renderChatFooter={() => (
          <>
            {mentionChoices.length > 0 ? (
              <MentionList members={mentionChoices} onPick={pickMention} />
            ) : null}
            {replyTo ? (
              <Strip
                icon="reply"
                label={`Replying to ${replyTo.author?.name ?? 'Former member'}`}
                onClose={() => setReplyTo(null)}
              />
            ) : null}
            {editing ? <Strip icon="pencil" label="Editing message" onClose={reset} /> : null}
            {photos.length > 0 ? (
              <PhotoTray
                photos={photos}
                onRemove={(uri) =>
                  setPhotos((current) => current.filter((photo) => photo.uri !== uri))
                }
              />
            ) : null}
          </>
        )}
        renderInputToolbar={(props: InputToolbarProps<ChatItem>) =>
          chat.canWrite ? (
            <Composer
              {...props}
              text={text}
              canSend={text.trim().length > 0 || photos.length > 0}
              editing={editing !== null}
              onSend={() => void send()}
              onLibrary={() => void addPhotos('library')}
              onCamera={() => void addPhotos('camera')}
              inputRef={input}
              onChangeText={setText}
            />
          ) : (
            <View style={styles.readOnly}>
              <AppText variant="caption" muted>
                This project is archived. Its chat is read-only.
              </AppText>
            </View>
          )
        }
        messagesContainerStyle={styles.list}
      />
    </ProjectShell>
  );
}

/** One message, with the press-and-hold sheet. Lives inside Gifted Chat to reach its action sheet. */
function MessageRow({
  message,
  photos,
  onReply,
  onEdit,
  onRetryPhotos,
  onRemovePhoto,
}: {
  message: ShownChatMessage;
  photos: ReturnType<ReturnType<typeof useProjectChat>['photosFor']>;
  onReply: () => void;
  onEdit: () => void;
  onRetryPhotos: (ids: string[]) => void;
  onRemovePhoto: (id: string) => void;
}) {
  const { actionSheet } = useChatContext();
  const { projectId } = useCurrentProject();

  const openActions = () => {
    const actions: { label: string; run: () => void; destructive?: boolean }[] = [];
    if (message.waiting) {
      if (message.waiting.failed)
        actions.push({
          label: 'Try again',
          run: () => void retryChange(message.waiting!.changeId),
        });
      actions.push({
        label: 'Delete',
        destructive: true,
        run: () => void discardChange(message.waiting!.changeId),
      });
    } else {
      actions.push({ label: 'Reply', run: onReply });
      if (message.body)
        actions.push({
          label: 'Copy text',
          run: () => void Clipboard.setStringAsync(message.body ?? ''),
        });
      if (message.canEdit) actions.push({ label: 'Edit', run: onEdit });
      if (message.canDelete) {
        actions.push({
          label: 'Delete',
          destructive: true,
          run: () => void deleteChatMessage(projectId, message.id),
        });
      }
    }
    const options = [...actions.map((action) => action.label), 'Cancel'];

    actionSheet().showActionSheetWithOptions(
      {
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: actions.findIndex((action) => action.destructive),
        tintColor: colors.text,
        destructiveColor: colors.danger,
      },
      (index) => {
        if (index !== undefined && index < actions.length) actions[index]?.run();
      },
    );
  };

  return (
    <ChatMessageView
      message={message}
      photos={photos}
      onLongPress={openActions}
      onRetryPhotos={onRetryPhotos}
      onRemovePhoto={onRemovePhoto}
    />
  );
}

function Composer({
  text,
  canSend,
  editing,
  onSend,
  onLibrary,
  onCamera,
  onChangeText,
  inputRef,
}: InputToolbarProps<ChatItem> & {
  text: string;
  canSend: boolean;
  editing: boolean;
  onSend: () => void;
  onLibrary: () => void;
  onCamera: () => void;
  onChangeText: (text: string) => void;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  return (
    <View style={styles.composer}>
      {editing ? null : (
        <>
          <Pressable
            onPress={onLibrary}
            style={styles.composerButton}
            accessibilityLabel="Add photos"
            hitSlop={4}
          >
            <Icon name="images" size={24} color={colors.secondary} />
          </Pressable>
          <Pressable
            onPress={onCamera}
            style={styles.composerButton}
            accessibilityLabel="Take a photo"
            hitSlop={4}
          >
            <Icon name="camera" size={24} color={colors.secondary} />
          </Pressable>
        </>
      )}
      <TextInput
        ref={inputRef}
        value={text}
        onChangeText={onChangeText}
        placeholder="Message this project"
        placeholderTextColor={colors.placeholder}
        multiline
        maxLength={4000}
        style={styles.input}
        accessibilityLabel="Message"
      />
      <Pressable
        onPress={onSend}
        disabled={!canSend}
        style={[styles.send, canSend ? null : styles.sendOff]}
        accessibilityRole="button"
        accessibilityLabel={editing ? 'Save edit' : 'Send'}
      >
        <Icon
          name={editing ? 'check' : 'arrow-up'}
          size={20}
          color={canSend ? colors.onBrand : colors.placeholder}
        />
      </Pressable>
    </View>
  );
}

function MentionList({
  members,
  onPick,
}: {
  members: ChatMember[];
  onPick: (member: ChatMember) => void;
}) {
  return (
    <View style={styles.mentions} accessibilityRole="menu">
      {members.map((member) => (
        <Pressable
          key={member.id}
          onPress={() => onPick(member)}
          style={styles.mentionRow}
          accessibilityRole="menuitem"
        >
          <View style={styles.mentionAvatar}>
            <AppText variant="micro" style={styles.mentionInitials}>
              {member.id === EVERYONE.id ? '@' : member.name.slice(0, 1).toUpperCase()}
            </AppText>
          </View>
          <AppText style={styles.mentionName}>{member.name}</AppText>
          {member.id === EVERYONE.id ? (
            <AppText variant="micro" muted>
              Everyone on this project
            </AppText>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

function Strip({
  icon,
  label,
  onClose,
}: {
  icon: 'reply' | 'pencil';
  label: string;
  onClose: () => void;
}) {
  return (
    <View style={styles.strip}>
      <Icon name={icon} size={16} color={colors.muted} />
      <AppText variant="caption" muted style={styles.stripLabel}>
        {label}
      </AppText>
      <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Cancel">
        <Icon name="x" size={16} color={colors.muted} />
      </Pressable>
    </View>
  );
}

function PhotoTray({
  photos,
  onRemove,
}: {
  photos: ImagePicker.ImagePickerAsset[];
  onRemove: (uri: string) => void;
}) {
  return (
    <View style={styles.tray}>
      {photos.map((photo) => (
        <View key={photo.uri}>
          <Image source={{ uri: photo.uri }} style={styles.trayPhoto} />
          <Pressable
            onPress={() => onRemove(photo.uri)}
            style={styles.trayRemove}
            hitSlop={8}
            accessibilityLabel="Remove photo"
          >
            <Icon name="x" size={12} color={colors.onDark} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function DayDivider({ date }: { date: Date | number }) {
  const day = new Date(date);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const label =
    day.toDateString() === today.toDateString()
      ? 'Today'
      : day.toDateString() === yesterday.toDateString()
        ? 'Yesterday'
        : day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <View style={styles.day}>
      <View style={styles.dayLine} />
      <AppText variant="micro" muted>
        {label}
      </AppText>
      <View style={styles.dayLine} />
    </View>
  );
}

/**
 * Shown while scrolled up. It counts messages that arrived since the member
 * scrolled away; tapping it jumps to the newest.
 */
function NewMessagesPill({ messages }: { messages: ShownChatMessage[] }) {
  const [since] = useState(() => Date.now());
  const arrived = messages.filter(
    (message) => !message.own && Date.parse(message.createdAt) > since,
  ).length;

  return (
    <View style={styles.pill}>
      <Icon name="arrow-down" size={16} color={colors.onDark} />
      <AppText variant="label" style={styles.pillText}>
        {arrived > 0 ? `${arrived} new ${arrived === 1 ? 'message' : 'messages'}` : 'Latest'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.background },
  // Gifted Chat's list runs bottom-up (inverted) and draws the empty state inside it without
  // turning it back, so it is flipped here to read the right way up.
  empty: { flex: 1, justifyContent: 'center', transform: [{ scaleY: -1 }] },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  composerButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  input: {
    ...typography.body,
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
    color: colors.text,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { backgroundColor: colors.surface },
  readOnly: {
    padding: spacing.lg,
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  mentions: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 6,
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
    paddingHorizontal: 14,
    minHeight: layout.touchTarget - 4,
  },
  mentionAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mentionInitials: { color: colors.secondary, fontWeight: '600' },
  mentionName: { flex: 1 },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  stripLabel: { flex: 1 },
  tray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md - 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  trayPhoto: { width: 56, height: 56, borderRadius: layout.radius },
  trayRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  dayLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.secondary,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pillText: { color: colors.onDark },
});
