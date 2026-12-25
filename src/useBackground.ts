import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_BACKGROUND, loadBackground, saveBackground, type Background } from './storage';

const MAX_SIDE = 1_600;

/** 화면에 맞게 줄여 다시 저장한다. 이때 사진에 들어 있던 촬영 위치 같은 정보도 빠진다. */
async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진 변환 실패'))), 'image/jpeg', 0.85),
  );
}

export type BackgroundControl = ReturnType<typeof useBackground>;

/** 배경 사진. 이 기기에만 저장하고 동기화와 내보내기에는 넣지 않는다. */
export function useBackground() {
  const [background, setBackground] = useState<Background | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const photo = background?.photo;

  useEffect(() => {
    // 배경을 못 읽어도 가계부는 그대로 쓸 수 있으므로 넘어간다.
    loadBackground().then(setBackground, () => {});
  }, []);

  useEffect(() => {
    if (!photo) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(photo);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo]);

  useEffect(() => {
    document.documentElement.classList.toggle('has-photo', url !== null);
  }, [url]);

  const transparency = background?.transparency;
  useEffect(() => {
    if (transparency === undefined) return;
    document.documentElement.style.setProperty('--panel', `${100 - transparency}%`);
  }, [transparency]);

  const save = useCallback(async (next: Background | null) => {
    await saveBackground(next);
    setBackground(next);
  }, []);

  const choose = useCallback(
    async (file: Blob) => save({ ...DEFAULT_BACKGROUND, ...background, photo: await shrink(file) }),
    [background, save],
  );

  return { background, url, save, choose };
}
