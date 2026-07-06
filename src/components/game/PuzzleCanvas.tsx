import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import {
  Canvas,
  Fill,
  Group,
  Image as SkiaImage,
  Path,
  Rect,
  Skia,
  useImage,
} from '@shopify/react-native-skia';
import type { SkImage, SkPath } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { CAMERA, GHOST_PREVIEW_OPACITY } from '../../config/constants';
import { colors } from '../../config/theme';
import { useSessionStore } from '../../state/useSessionStore';
import { useSettingsStore } from '../../state/useSettingsStore';

/**
 * The game canvas (CLAUDE.md §4.4):
 * - pan + pinch-zoom are always available;
 * - dragging a piece takes priority over canvas pan while held (decided by a
 *   hit test at gesture start, run on the UI thread against a mirrored list
 *   of piece positions so the very first frame already knows the answer);
 * - the actively dragged piece is driven by Reanimated shared values so drag
 *   updates never touch the JS thread; state is committed on release, where
 *   the snap check runs (position AND rotation tolerance, §4.3).
 */

interface HitEntry {
  id: string;
  x: number;
  y: number;
  r: number;
}

interface Props {
  /** Owned by GameScreen so the HUD's rotate button can read current zoom. */
  zoom: SharedValue<number>;
  /** Increment to re-fit the camera (HUD re-center button). */
  recenterNonce?: number;
}

// 'worklet': called from useDerivedValue on the UI runtime (DraggedPieceView);
// without the directive Reanimated 4 throws "Tried to synchronously call a
// Remote Function" — a fatal crash — the moment a piece is dragged.
const deg2rad = (deg: number): number => {
  'worklet';
  return (deg * Math.PI) / 180;
};

interface PieceViewProps {
  path: SkPath;
  x: number;
  y: number;
  rotation: number;
  image: SkImage | null;
  imageOffsetX: number;
  imageOffsetY: number;
  imageWidth: number;
  imageHeight: number;
  selected: boolean;
  locked: boolean;
}

const PieceView = React.memo(function PieceView(props: PieceViewProps) {
  return (
    <Group
      transform={[
        { translateX: props.x },
        { translateY: props.y },
        { rotate: deg2rad(props.rotation) },
      ]}
    >
      <Group clip={props.path}>
        {props.image ? (
          <SkiaImage
            image={props.image}
            x={props.imageOffsetX}
            y={props.imageOffsetY}
            width={props.imageWidth}
            height={props.imageHeight}
            fit="fill"
          />
        ) : (
          <Path path={props.path} color={colors.surfaceAlt} />
        )}
      </Group>
      <Path
        path={props.path}
        style="stroke"
        strokeWidth={props.selected ? 4 : 1.4}
        color={props.selected ? colors.accent : props.locked ? 'rgba(0,0,0,0.22)' : colors.pieceStroke}
      />
    </Group>
  );
});

interface DraggedPieceViewProps extends Omit<PieceViewProps, 'x' | 'y' | 'locked'> {
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
}

function DraggedPieceView(props: DraggedPieceViewProps) {
  const { dragX, dragY, rotation } = props;
  const transform = useDerivedValue(() => [
    { translateX: dragX.value },
    { translateY: dragY.value },
    { rotate: deg2rad(rotation) },
  ]);
  return (
    <Group transform={transform}>
      <Group clip={props.path}>
        {props.image ? (
          <SkiaImage
            image={props.image}
            x={props.imageOffsetX}
            y={props.imageOffsetY}
            width={props.imageWidth}
            height={props.imageHeight}
            fit="fill"
          />
        ) : (
          <Path path={props.path} color={colors.surfaceAlt} />
        )}
      </Group>
      <Path path={props.path} style="stroke" strokeWidth={4} color={colors.accent} />
    </Group>
  );
}

export function PuzzleCanvas({ zoom, recenterNonce = 0 }: Props) {
  const geometry = useSessionStore((s) => s.geometry);
  const placements = useSessionStore((s) => s.placements);
  const pieceOrder = useSessionStore((s) => s.pieceOrder);
  const selectedPieceId = useSessionStore((s) => s.selectedPieceId);
  const scatterBounds = useSessionStore((s) => s.scatterBounds);
  const puzzle = useSessionStore((s) => s.puzzle);
  const showGhostPreview = useSettingsStore((s) => s.showGhostPreview);

  const image = useImage(puzzle?.imageUrl ?? null);

  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number } | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Camera: screen = cam + world * scale.
  const camX = useSharedValue(0);
  const camY = useSharedValue(0);
  const scale = zoom;

  const draggingId = useSharedValue<string | null>(null);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const grabDX = useSharedValue(0);
  const grabDY = useSharedValue(0);
  const panStartCamX = useSharedValue(0);
  const panStartCamY = useSharedValue(0);
  const pinchStartScale = useSharedValue(1);
  const pinchStartCamX = useSharedValue(0);
  const pinchStartCamY = useSharedValue(0);
  const pinchFocalX = useSharedValue(0);
  const pinchFocalY = useSharedValue(0);
  const hitList = useSharedValue<HitEntry[]>([]);

  // Skia paths are parsed once per generated geometry.
  const pathById = useMemo(() => {
    const map = new Map<string, SkPath>();
    if (geometry) {
      for (const piece of geometry.pieces) {
        const path = Skia.Path.MakeFromSVGString(piece.pathSvg);
        if (path) map.set(piece.id, path);
      }
    }
    return map;
  }, [geometry]);

  const pieceById = useMemo(() => {
    const map = new Map<string, NonNullable<typeof geometry>['pieces'][number]>();
    if (geometry) for (const piece of geometry.pieces) map.set(piece.id, piece);
    return map;
  }, [geometry]);

  // Mirror unlocked piece positions to the UI thread for hit testing (drag
  // start must know piece-vs-canvas before any JS round trip). Circle tests
  // against hitRadius over-approximate rotated outlines, which is fine for
  // finger-sized targets. Topmost piece wins: the list follows render order.
  useEffect(() => {
    const entries: HitEntry[] = [];
    for (const id of pieceOrder) {
      const placement = placements[id];
      const piece = pieceById.get(id);
      if (!placement || placement.locked || !piece) continue;
      entries.push({ id, x: placement.x, y: placement.y, r: piece.hitRadius });
    }
    hitList.value = entries;
  }, [pieceOrder, placements, pieceById, hitList]);

  // Camera fit: never zoom out so far that the board becomes a small patch —
  // the image should dominate the screen (board >= initialBoardFraction of
  // the limiting dimension); outlying pieces are reached by pan/re-center.
  const fitCamera = useCallback(() => {
    if (!canvasSize || !scatterBounds || !geometry) return;
    const fitBounds = Math.min(
      canvasSize.width / (scatterBounds.width * CAMERA.fitPadding),
      canvasSize.height / (scatterBounds.height * CAMERA.fitPadding),
    );
    const fitBoard =
      Math.min(canvasSize.width / geometry.puzzleWidth, canvasSize.height / geometry.puzzleHeight) *
      CAMERA.initialBoardFraction;
    const s = Math.min(Math.max(Math.max(fitBounds, fitBoard), CAMERA.minZoom), CAMERA.maxZoom);
    scale.value = s;
    // Center on the board (the scatter ring is symmetric around it).
    camX.value = canvasSize.width / 2 - (geometry.puzzleWidth / 2) * s;
    camY.value = canvasSize.height / 2 - (geometry.puzzleHeight / 2) * s;
  }, [canvasSize, scatterBounds, geometry, camX, camY, scale]);

  // First layout / new puzzle instance.
  const fittedSeedRef = useRef<number | null>(null);
  useEffect(() => {
    if (!canvasSize || !geometry) return;
    if (fittedSeedRef.current === geometry.seed) return;
    fittedSeedRef.current = geometry.seed;
    fitCamera();
  }, [canvasSize, geometry, fitCamera]);

  // HUD re-center button.
  useEffect(() => {
    if (recenterNonce > 0) fitCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterNonce]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setCanvasSize({ width, height });
  }, []);

  // --- JS-side gesture handlers (called via runOnJS) -----------------------

  const onGrabPiece = useCallback((id: string) => {
    setDraggedId(id);
    useSessionStore.getState().grabPiece(id);
  }, []);

  const onDropPiece = useCallback((id: string, x: number, y: number, zoomLevel: number) => {
    useSessionStore.getState().dropPiece(id, x, y, zoomLevel);
    setDraggedId(null);
  }, []);

  const hitTestJS = useCallback((wx: number, wy: number): string | null => {
    const state = useSessionStore.getState();
    const geo = state.geometry;
    if (!geo) return null;
    for (let i = state.pieceOrder.length - 1; i >= 0; i--) {
      const id = state.pieceOrder[i];
      const placement = state.placements[id];
      const piece = geo.pieces.find((p) => p.id === id);
      if (!placement || placement.locked || !piece) continue;
      const dx = wx - placement.x;
      const dy = wy - placement.y;
      if (dx * dx + dy * dy <= piece.hitRadius * piece.hitRadius) return id;
    }
    return null;
  }, []);

  const onTap = useCallback(
    (wx: number, wy: number) => {
      const id = hitTestJS(wx, wy);
      useSessionStore.getState().selectPiece(id);
    },
    [hitTestJS],
  );

  const onDoubleTap = useCallback(
    (wx: number, wy: number, zoomLevel: number) => {
      const id = hitTestJS(wx, wy);
      if (id) {
        useSessionStore.getState().selectPiece(id);
        useSessionStore.getState().rotatePiece(id, zoomLevel);
      }
    },
    [hitTestJS],
  );

  // --- Gestures -------------------------------------------------------------

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart((e) => {
      'worklet';
      const wx = (e.x - camX.value) / scale.value;
      const wy = (e.y - camY.value) / scale.value;
      const list = hitList.value;
      let found: HitEntry | null = null;
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        const dx = wx - it.x;
        const dy = wy - it.y;
        if (dx * dx + dy * dy <= it.r * it.r) {
          found = it;
          break;
        }
      }
      if (found) {
        draggingId.value = found.id;
        grabDX.value = found.x - wx;
        grabDY.value = found.y - wy;
        dragX.value = found.x;
        dragY.value = found.y;
        runOnJS(onGrabPiece)(found.id);
      } else {
        draggingId.value = null;
        panStartCamX.value = camX.value;
        panStartCamY.value = camY.value;
      }
    })
    .onUpdate((e) => {
      'worklet';
      if (draggingId.value !== null) {
        const wx = (e.x - camX.value) / scale.value;
        const wy = (e.y - camY.value) / scale.value;
        dragX.value = wx + grabDX.value;
        dragY.value = wy + grabDY.value;
      } else {
        camX.value = panStartCamX.value + e.translationX;
        camY.value = panStartCamY.value + e.translationY;
      }
    })
    .onFinalize(() => {
      'worklet';
      if (draggingId.value !== null) {
        runOnJS(onDropPiece)(draggingId.value, dragX.value, dragY.value, scale.value);
        draggingId.value = null;
      }
    });

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      'worklet';
      pinchStartScale.value = scale.value;
      pinchStartCamX.value = camX.value;
      pinchStartCamY.value = camY.value;
      pinchFocalX.value = e.focalX;
      pinchFocalY.value = e.focalY;
    })
    .onUpdate((e) => {
      'worklet';
      const raw = pinchStartScale.value * e.scale;
      const s = Math.min(Math.max(raw, CAMERA.minZoom), CAMERA.maxZoom);
      const ratio = s / pinchStartScale.value;
      // Keep the world point under the initial focal fixed; follow the
      // current focal so two-finger drags also pan.
      camX.value = e.focalX - (pinchFocalX.value - pinchStartCamX.value) * ratio;
      camY.value = e.focalY - (pinchFocalY.value - pinchStartCamY.value) * ratio;
      scale.value = s;
    });

  const tap = Gesture.Tap()
    .maxDuration(250)
    .onEnd((e) => {
      'worklet';
      const wx = (e.x - camX.value) / scale.value;
      const wy = (e.y - camY.value) / scale.value;
      runOnJS(onTap)(wx, wy);
    });

  // Secondary rotation input: double-tap a piece to rotate it 90°.
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      'worklet';
      const wx = (e.x - camX.value) / scale.value;
      const wy = (e.y - camY.value) / scale.value;
      runOnJS(onDoubleTap)(wx, wy, scale.value);
    });

  const composed = Gesture.Simultaneous(pinch, pan, Gesture.Exclusive(doubleTap, tap));

  const cameraTransform = useDerivedValue(() => [
    { translateX: camX.value },
    { translateY: camY.value },
    { scale: scale.value },
  ]);

  if (!geometry) return <View style={styles.root} />;

  const W = geometry.puzzleWidth;
  const H = geometry.puzzleHeight;
  const lockedIds = geometry.pieces.filter((p) => placements[p.id]?.locked).map((p) => p.id);
  const draggedPiece = draggedId ? pieceById.get(draggedId) : undefined;
  const draggedPath = draggedId ? pathById.get(draggedId) : undefined;

  return (
    <GestureDetector gesture={composed}>
      <View style={styles.root} onLayout={onLayout}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Fill color={colors.canvasBackground} />
          <Group transform={cameraTransform}>
            {/* Board frame + optional ghost guide */}
            <Rect x={0} y={0} width={W} height={H} color="rgba(255,255,255,0.04)" />
            {showGhostPreview && image && (
              <Group opacity={GHOST_PREVIEW_OPACITY}>
                <SkiaImage image={image} x={0} y={0} width={W} height={H} fit="fill" />
              </Group>
            )}
            <Rect
              x={0}
              y={0}
              width={W}
              height={H}
              style="stroke"
              strokeWidth={2}
              color={colors.boardFrame}
            />

            {/* Locked pieces sit at their slots, beneath everything loose */}
            {lockedIds.map((id) => {
              const piece = pieceById.get(id);
              const path = pathById.get(id);
              if (!piece || !path) return null;
              return (
                <PieceView
                  key={id}
                  path={path}
                  x={piece.correctX}
                  y={piece.correctY}
                  rotation={0}
                  image={image}
                  imageOffsetX={piece.imageOffsetX}
                  imageOffsetY={piece.imageOffsetY}
                  imageWidth={W}
                  imageHeight={H}
                  selected={false}
                  locked
                />
              );
            })}

            {/* Loose pieces in z-order (most recently grabbed on top) */}
            {pieceOrder.map((id) => {
              if (id === draggedId) return null;
              const piece = pieceById.get(id);
              const path = pathById.get(id);
              const placement = placements[id];
              if (!piece || !path || !placement || placement.locked) return null;
              return (
                <PieceView
                  key={id}
                  path={path}
                  x={placement.x}
                  y={placement.y}
                  rotation={placement.rotation}
                  image={image}
                  imageOffsetX={piece.imageOffsetX}
                  imageOffsetY={piece.imageOffsetY}
                  imageWidth={W}
                  imageHeight={H}
                  selected={id === selectedPieceId}
                  locked={false}
                />
              );
            })}

            {/* Actively dragged piece rides shared values on the UI thread */}
            {draggedId && draggedPiece && draggedPath && placements[draggedId] && (
              <DraggedPieceView
                path={draggedPath}
                dragX={dragX}
                dragY={dragY}
                rotation={placements[draggedId].rotation}
                image={image}
                imageOffsetX={draggedPiece.imageOffsetX}
                imageOffsetY={draggedPiece.imageOffsetY}
                imageWidth={W}
                imageHeight={H}
                selected
              />
            )}
          </Group>
        </Canvas>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvasBackground },
});
