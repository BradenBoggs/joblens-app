import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Skeleton } from '@/components/skeleton';
import { runUploadQueue } from '@/features/uploads/upload-queue';
import { colors, layout, shell, spacing } from '@/theme/tokens';

import {
  type Annotation,
  copyAnnotation,
  labelSize,
  type MarkupTool,
  markupColors,
  markupWeights,
  type TextAnnotation,
} from './annotations';
import { drawMarkupPicture } from './draw-markup-picture';
import { editorColors, Ink, MarkupDock } from './markup-dock';
import { emptyHistory, markupHistory } from './markup-history';
import {
  commitMarkup,
  keepEditing,
  lastMarkupColor,
  markupSavesQuery,
  rememberMarkupColor,
  savedMarkupQuery,
  targetKey,
} from './markup-saves';
import { MarkupStage } from './markup-stage';
import { type MarkupPhoto, useMarkupPhoto } from './use-markup-photo';

/** Labels pick from fewer inks, to fit above the keyboard. */
const labelInks = markupColors.filter((ink) =>
  ['#dc2626', '#facc15', '#ffffff', '#000000'].includes(ink.value),
);

type Pen = { tool: MarkupTool; color: string; strokeWidth: number; filled: boolean };

/**
 * Markup for one photo or a run of them (the photos just taken). Changes are kept as
 * they are made; leaving a photo (another photo in the strip, ✓, or closing the app)
 * draws them into the photo and sends them when there is signal.
 */
export function MarkupEditorScreen({
  photos,
  initialKey,
  onDone,
}: {
  photos: MarkupPhoto[];
  initialKey: string;
  onDone: () => void;
}) {
  const [currentKey, setCurrentKey] = useState(initialKey);
  const index = Math.max(
    0,
    photos.findIndex((photo) => targetKey(photo.target) === currentKey),
  );
  const photo = photos[index];
  // Arrow is ready with the last color, every time markup opens.
  const [pen, setPen] = useState<Pen>({
    tool: 'arrow',
    color: '#dc2626',
    strokeWidth: markupWeights[1].value,
    filled: true,
  });
  useEffect(() => {
    void lastMarkupColor().then((color) => color && setPen((current) => ({ ...current, color })));
  }, []);
  const { data: saves = [] } = useQuery(markupSavesQuery);

  if (!photo) return null;

  return (
    <GestureHandlerRootView style={styles.screen}>
      <StatusBar style="light" />
      <PhotoEditor
        key={targetKey(photo.target)}
        photo={photo}
        counter={photos.length > 1 ? `${index + 1} of ${photos.length}` : null}
        pen={pen}
        onPen={(next) => {
          if (next.color !== pen.color) void rememberMarkupColor(next.color);
          setPen(next);
        }}
        onDone={onDone}
        strip={
          photos.length > 1 ? (
            <Strip
              photos={photos}
              currentKey={targetKey(photo.target)}
              marked={(key) =>
                saves.some(
                  (save) =>
                    (save.id === key || save.capture_id === key || save.media_public_id === key) &&
                    save.annotation_data !== '[]',
                )
              }
              onSelect={setCurrentKey}
            />
          ) : null
        }
      />
    </GestureHandlerRootView>
  );
}

function PhotoEditor({
  photo,
  counter,
  pen,
  onPen,
  onDone,
  strip,
}: {
  photo: MarkupPhoto;
  counter: string | null;
  pen: Pen;
  onPen: (pen: Pen) => void;
  onDone: () => void;
  strip: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const document = useMarkupPhoto(photo);
  const [history, dispatch] = useReducer(markupHistory, emptyHistory);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const marks = history.present;

  if (!loaded && document.marks) {
    setLoaded(true);
    dispatch({ type: 'load', marks: document.marks });
  }

  // Keep every change on the phone as it is made. Writes go one after another, so the
  // last one wins and leaving the photo waits for them.
  const writes = useRef<Promise<void>>(Promise.resolve());
  const changed = useRef(false);
  // The photo stays the same for this editor; the list it came from may be rebuilt.
  const latest = useRef({ document, marks, target: photo.target });
  useLayoutEffect(() => {
    latest.current = { document, marks, target: photo.target };
  });
  useEffect(() => {
    if (!loaded || !changed.current) return;
    const { document: current, target } = latest.current;
    writes.current = writes.current
      .then(() => keepEditing(target, marks, current.baseVersion))
      .catch(() => undefined);
  }, [loaded, marks]);

  const commit = useCallback(() => {
    const { document: current, target } = latest.current;
    const image = current.image;
    writes.current = writes.current
      .then(() =>
        commitMarkup(
          target,
          image ? (next: Annotation[]) => drawMarkupPicture(image, next) : null,
          { marks: current.serverMarks, version: current.baseVersion },
        ),
      )
      .then((queued) => {
        if (queued) void runUploadQueue();
      })
      .catch(() => undefined);
  }, []);

  // Leaving this photo (the strip, ✓ or closing markup) or putting the app away sends the marks.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') commit();
    });

    return () => {
      subscription.remove();
      commit();
    };
  }, [commit]);

  const apply = (next: Annotation[]) => {
    changed.current = true;
    dispatch({ type: 'apply', marks: next });
  };
  const selected = marks.find((item) => item.id === selectedId) ?? null;
  const editingLabel = marks.find((item) => item.id === editingTextId) as
    TextAnnotation | undefined;

  const changeSelected = (edit: Partial<Annotation>) =>
    selected &&
    apply(
      marks.map((item) => (item.id === selected.id ? ({ ...item, ...edit } as Annotation) : item)),
    );

  const finishText = () => {
    if (!editingTextId) return;
    const label = marks.find((item) => item.id === editingTextId);
    if (label?.type === 'text' && label.text.trim() === '') {
      dispatch({ type: 'change', marks: marks.filter((item) => item.id !== editingTextId) });
      setSelectedId(null);
    }
    dispatch({ type: 'finish' });
    setEditingTextId(null);
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top }]}>
        <View style={styles.topBar}>
          <AppText variant="barTitle" style={styles.counter}>
            {counter ?? ''}
          </AppText>
          <View style={styles.history} pointerEvents="box-none">
            <BarButton
              icon="undo"
              label="Undo"
              disabled={history.past.length === 0 || editingTextId !== null}
              onPress={() => {
                changed.current = true;
                setSelectedId(null);
                dispatch({ type: 'undo' });
              }}
            />
            <BarButton
              icon="redo"
              label="Redo"
              disabled={history.future.length === 0 || editingTextId !== null}
              onPress={() => {
                changed.current = true;
                dispatch({ type: 'redo' });
              }}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done"
            hitSlop={8}
            onPress={() => {
              finishText();
              onDone();
            }}
            style={({ pressed }) => [styles.done, pressed && styles.donePressed]}
          >
            <Icon name="check" size={22} color={colors.onBrand} />
          </Pressable>
        </View>
      </View>

      {document.image && loaded ? (
        <MarkupStage
          image={document.image}
          marks={marks}
          selectedId={selectedId}
          editingTextId={editingTextId}
          tool={pen.tool}
          color={pen.color}
          strokeWidth={pen.strokeWidth}
          waiting={photo.waiting}
          newId={() => Crypto.randomUUID()}
          onSelect={(id) => {
            if (editingTextId) finishText();
            setSelectedId(id);
            const item = marks.find((mark) => mark.id === id);
            if (item) onPen({ ...pen, color: item.color, strokeWidth: item.stroke_width });
          }}
          onStart={() => {
            changed.current = true;
            dispatch({ type: 'start' });
          }}
          onChange={(next) => dispatch({ type: 'change', marks: next })}
          onFinish={() => dispatch({ type: 'finish' })}
          onEditText={(label, at) => {
            if (editingTextId) finishText();
            changed.current = true;
            dispatch({ type: 'start' });
            if (label) {
              setSelectedId(label.id);
              setEditingTextId(label.id);

              return;
            }
            const id = Crypto.randomUUID();
            const created: TextAnnotation = {
              id,
              type: 'text',
              color: pen.color,
              stroke_width: pen.strokeWidth,
              x: at.x,
              y: at.y,
              text: '',
              font_size: labelSize(pen.strokeWidth),
              filled: pen.filled,
            };
            dispatch({ type: 'change', marks: [...marks, created] });
            setSelectedId(id);
            setEditingTextId(id);
          }}
          onCopy={() => {
            if (!selected) return;
            const copy = copyAnnotation(selected, Crypto.randomUUID());
            apply([...marks, copy]);
            setSelectedId(copy.id);
          }}
          onDelete={() => {
            if (!selected) return;
            apply(marks.filter((item) => item.id !== selected.id));
            setSelectedId(null);
          }}
        />
      ) : (
        <View style={styles.loading}>
          {document.unavailable ? (
            <Icon name="cloud-off" size={32} color={colors.placeholder} />
          ) : (
            <Skeleton height={320} radius={layout.radius} />
          )}
        </View>
      )}

      {editingLabel ? (
        <>
          <TextInput
            autoFocus
            value={editingLabel.text}
            onChangeText={(text) =>
              dispatch({
                type: 'change',
                marks: marks.map((item) =>
                  item.id === editingLabel.id
                    ? { ...editingLabel, text: text.slice(0, 500) }
                    : item,
                ),
              })
            }
            onSubmitEditing={finishText}
            onBlur={finishText}
            multiline
            submitBehavior="blurAndSubmit"
            accessibilityLabel="Label"
            style={styles.hiddenInput}
          />
          <KeyboardStickyView style={styles.textBar}>
            {labelInks.map((ink) => (
              <Ink
                key={ink.value}
                ink={ink}
                size={24}
                selected={ink.value === editingLabel.color}
                onPress={(color) => {
                  onPen({ ...pen, color });
                  dispatch({
                    type: 'change',
                    marks: marks.map((item) =>
                      item.id === editingLabel.id ? { ...editingLabel, color } : item,
                    ),
                  });
                }}
              />
            ))}
            {([true, false] as const).map((filled) => (
              <Pressable
                key={String(filled)}
                accessibilityRole="button"
                accessibilityState={{ selected: (editingLabel.filled ?? false) === filled }}
                onPress={() => {
                  onPen({ ...pen, filled });
                  dispatch({
                    type: 'change',
                    marks: marks.map((item) =>
                      item.id === editingLabel.id ? { ...editingLabel, filled } : item,
                    ),
                  });
                }}
                style={[
                  styles.labelStyle,
                  (editingLabel.filled ?? false) === filled && styles.labelStyleSelected,
                ]}
              >
                <AppText variant="label" style={styles.labelStyleText}>
                  {filled ? 'Aa Filled' : 'Aa Plain'}
                </AppText>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={finishText} style={styles.textDone}>
              <AppText variant="label" style={styles.textDoneText}>
                Done
              </AppText>
            </Pressable>
          </KeyboardStickyView>
        </>
      ) : (
        <>
          {strip}
          <MarkupDock
            tool={pen.tool}
            color={pen.color}
            strokeWidth={pen.strokeWidth}
            bottomInset={insets.bottom}
            onTool={(tool) => {
              setSelectedId(null);
              onPen({ ...pen, tool });
            }}
            onColor={(color) => {
              onPen({ ...pen, color });
              changeSelected({ color });
            }}
            onWeight={(strokeWidth) => {
              onPen({ ...pen, strokeWidth });
              changeSelected(
                selected?.type === 'text'
                  ? { stroke_width: strokeWidth, font_size: labelSize(strokeWidth) }
                  : { stroke_width: strokeWidth },
              );
            }}
          />
        </>
      )}
    </View>
  );
}

function BarButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'undo' | 'redo';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={(layout.touchTarget - shell.barButton) / 2}
      onPress={onPress}
      style={styles.barButton}
    >
      <Icon name={icon} size={shell.barIcon} color={disabled ? editorColors.off : colors.onDark} />
    </Pressable>
  );
}

/** This session's photos. A dot marks the ones with markup. */
function Strip({
  photos,
  currentKey,
  marked,
  onSelect,
}: {
  photos: MarkupPhoto[];
  currentKey: string;
  marked: (key: string) => boolean;
  onSelect: (key: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
      style={styles.stripScroll}
    >
      {photos.map((photo, index) => {
        const key = targetKey(photo.target);
        const current = key === currentKey;

        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`Photo ${index + 1}`}
            accessibilityState={{ selected: current }}
            onPress={() => onSelect(key)}
            style={[styles.stripPhoto, current && styles.stripPhotoCurrent]}
          >
            <StripImage photo={photo} />
            {marked(key) ? (
              <View style={styles.stripDot}>
                <View style={styles.stripDotInner} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A photo that uploaded while the camera was open is shown from JobLens. */
function StripImage({ photo }: { photo: MarkupPhoto }) {
  const { target } = photo;
  const { data } = useQuery({
    ...savedMarkupQuery(target.projectId, target.mediaId ?? ''),
    enabled: photo.thumbnailUri === null && target.mediaId !== null,
  });
  const uri = photo.thumbnailUri ?? data?.original_preview_url ?? null;

  return (
    <Image
      source={uri ? { uri } : null}
      style={styles.stripImage}
      contentFit="cover"
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  top: { zIndex: 1 },
  topBar: {
    height: shell.barHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  counter: { color: colors.onDark, minWidth: 60 },
  history: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  barButton: {
    width: shell.barButton,
    height: shell.barButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  done: {
    marginLeft: 'auto',
    width: 44,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePressed: { backgroundColor: colors.brandPressed },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -10 },
  textBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: editorColors.dock,
  },
  labelStyle: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: layout.radius,
  },
  labelStyleSelected: { backgroundColor: editorColors.selectedWeight },
  labelStyleText: { color: colors.onDark },
  textDone: { marginLeft: 'auto', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  textDoneText: { color: colors.brand },
  stripScroll: { flexGrow: 0 },
  strip: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    height: 72,
  },
  stripPhoto: { width: 44, height: 44, borderRadius: 6, opacity: 0.6 },
  stripPhotoCurrent: {
    width: 52,
    height: 52,
    opacity: 1,
    borderWidth: 2,
    borderColor: colors.onDark,
  },
  stripImage: { flex: 1, borderRadius: 5 },
  stripDot: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.onDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripDotInner: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#dc2626' },
});
