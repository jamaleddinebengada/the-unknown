import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';
import { colors } from '@/constants/theme';

type Glyph = keyof typeof MaterialCommunityIcons.glyphMap;
/** Professional vector icon for every activity category (replaces emoji). */
export const CAT_GLYPH: Record<string, Glyph> = {
  coffee: 'coffee-outline', food: 'silverware-fork-knife', football: 'soccer', basketball: 'basketball', tennis: 'tennis',
  padel: 'racquetball', gym: 'dumbbell', walking: 'walk', running: 'run-fast', cinema: 'movie-open-outline', gaming: 'gamepad-variant-outline',
  shopping: 'shopping-outline', photography: 'camera-outline', beach: 'beach', travel: 'airplane', roadtrip: 'car-outline', hiking: 'hiking',
  networking: 'briefcase-outline', language: 'translate', cooking: 'chef-hat', music: 'music-note-outline', creative: 'palette-outline',
  study: 'book-open-variant', talk: 'chat-outline', surprise: 'star-four-points-outline',
};
/** Scenes used by AI companions' lifestyle pictures. */
export const SCENE_GLYPH: Record<string, Glyph> = {
  cafe: 'coffee-outline', restaurant: 'silverware-fork-knife', stadium: 'soccer', court: 'tennis', gym: 'dumbbell', park: 'tree-outline',
  track: 'run-fast', cinema: 'movie-open-outline', games: 'gamepad-variant-outline', market: 'shopping-outline', camera: 'camera-outline',
  beach: 'beach', plane: 'airplane', road: 'car-outline', mountain: 'image-filter-hdr', office: 'briefcase-outline', books: 'translate',
  kitchen: 'chef-hat', concert: 'music-note-outline', studio: 'palette-outline', library: 'book-open-variant', terrace: 'weather-sunset',
  stars: 'star-four-points-outline', hospital: 'stethoscope', laptop: 'laptop', classroom: 'school-outline', city: 'city-variant-outline', basket: 'basketball',
};

export function CatIcon({ id, size = 18, color, bg, box }: { id?: string | null; size?: number; color?: string; bg?: string; box?: number }) {
  const g = (id && CAT_GLYPH[id]) || 'star-four-points-outline';
  const icon = <MaterialCommunityIcons name={g} size={size} color={color ?? colors.text} />;
  if (!box) return icon;
  return <View style={{ width: box, height: box, borderRadius: box / 2.6, backgroundColor: bg ?? colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>;
}
