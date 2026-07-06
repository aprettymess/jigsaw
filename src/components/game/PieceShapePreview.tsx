import React, { useMemo } from 'react';
import { Canvas, Group, Path, Skia } from '@shopify/react-native-skia';

import { colors } from '../../config/theme';
import { generatePuzzleGeometry } from '../../engine';
import type { TabStyle } from '../../types';

interface Props {
  tabStyle: TabStyle;
  size?: number;
  selected?: boolean;
}

/**
 * Tab-style preview for the Difficulty Picker (CLAUDE.md §6.3): renders a
 * fixed-seed 2×2 sample through the real generator so the preview always
 * matches what the chosen style actually produces.
 */
export function PieceShapePreview({ tabStyle, size = 72, selected = false }: Props) {
  const paths = useMemo(() => {
    const geometry = generatePuzzleGeometry({
      imageWidth: 200,
      imageHeight: 200,
      targetPieceCount: 4,
      seed: 1234,
      tabStyle,
    });
    return geometry.pieces
      .map((piece) => ({
        path: Skia.Path.MakeFromSVGString(piece.pathSvg),
        x: piece.correctX,
        y: piece.correctY,
      }))
      .filter((p): p is { path: NonNullable<ReturnType<typeof Skia.Path.MakeFromSVGString>>; x: number; y: number } => p.path != null);
  }, [tabStyle]);

  const pad = 8;
  const scale = (size - pad * 2) / 200;

  return (
    <Canvas style={{ width: size, height: size }}>
      <Group transform={[{ translateX: pad }, { translateY: pad }, { scale }]}>
        {paths.map((p, i) => (
          <Path
            key={i}
            path={p.path}
            style="stroke"
            strokeWidth={4}
            color={selected ? colors.primary : colors.textDim}
            transform={[{ translateX: p.x }, { translateY: p.y }]}
          />
        ))}
      </Group>
    </Canvas>
  );
}
