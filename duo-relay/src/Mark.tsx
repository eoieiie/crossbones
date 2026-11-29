// DUO-30. Two crossed bones as inline SVG in the accent color. No other decoration.
import { Mark as SharedMark } from '@crossbones/ui';

export function Mark({ size = 28 }: { size?: number }) {
  return <SharedMark size={size} />;
}
