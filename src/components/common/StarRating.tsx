import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../config/theme';

interface Props {
  stars: number;
  size?: number;
}

/** Text-glyph stars — keeps this build free of icon-font dependencies. */
export function StarRating({ stars, size = 16 }: Props) {
  return (
    <View style={styles.row}>
      {[1, 2, 3].map((i) => (
        <Text
          key={i}
          style={{ fontSize: size, lineHeight: size + 4, color: i <= stars ? colors.accent : colors.border }}
        >
          {i <= stars ? '★' : '☆'}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
});
