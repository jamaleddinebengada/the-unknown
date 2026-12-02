import { BottomSheet, SheetAction } from './Overlay';
import { t } from '@/i18n';
import type { PhotoSource } from '@/lib/media';

export function PhotoSourceSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (s: PhotoSource) => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <SheetAction icon="camera-outline" label={t('photo.camera')} onPress={() => { onClose(); setTimeout(() => onPick('camera'), 250); }} />
      <SheetAction icon="images-outline" label={t('photo.gallery')} onPress={() => { onClose(); setTimeout(() => onPick('library'), 250); }} />
    </BottomSheet>
  );
}
