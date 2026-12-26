import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BACKGROUND_SLOTS,
  DEFAULT_BACKGROUND,
  loadBackground,
  saveBackground,
  type Background,
  type BackgroundSlot,
} from './storage';

/** 4K 모니터에서도 늘어나 보이지 않는 크기. iOS 캔버스 한도(약 1,677만 화소)보다는 작다. */
const MAX_SIDE = 3_840;
const JPEG_QUALITY = 0.92;

/** 화면에 맞게 줄여 다시 저장한다. 이때 사진에 들어 있던 촬영 위치 같은 정보도 빠진다. */
async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진 변환 실패'))), 'image/jpeg', JPEG_QUALITY),
  );
}

type Saved = Partial<Record<BackgroundSlot, Background>>;

export type BackgroundControl = ReturnType<typeof useBackground>;

/**
 * 화면별 배경 사진. 따로 고르지 않은 화면은 공통 사진을 쓴다.
 * 이 기기에만 저장하고 동기화와 내보내기에는 넣지 않는다.
 */
export function useBackground(screen: Exclude<BackgroundSlot, 'common'>) {
  const [saved, setSaved] = useState<Saved>({});
  /** 설정에서 고르는 동안에는 그 화면의 배경을 미리 보여준다. */
  const [preview, setPreview] = useState<BackgroundSlot | null>(null);
  const urls = useRef(new Map<Blob, string>());

  useEffect(() => {
    for (const slot of BACKGROUND_SLOTS) {
      // 배경을 못 읽어도 가계부는 그대로 쓸 수 있으므로 넘어간다.
      loadBackground(slot).then(
        (background) => background && setSaved((all) => ({ ...all, [slot]: background })),
        () => {},
      );
    }
  }, []);

  const urlOf = useCallback((background: Background) => {
    const known = urls.current.get(background.photo);
    if (known) return known;
    const url = URL.createObjectURL(background.photo);
    urls.current.set(background.photo, url);
    return url;
  }, []);

  const shown = saved[preview ?? screen] ?? saved.common ?? null;
  const transparency = shown?.transparency;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('has-photo', transparency !== undefined);
    if (transparency !== undefined) root.style.setProperty('--panel', `${100 - transparency}%`);
  }, [transparency]);

  const save = useCallback(async (slot: BackgroundSlot, next: Background | null) => {
    await saveBackground(slot, next);
    setSaved((all) => ({ ...all, [slot]: next ?? undefined }));
  }, []);

  const choose = useCallback(
    async (slot: BackgroundSlot, file: Blob) =>
      save(slot, { ...DEFAULT_BACKGROUND, ...(saved[slot] ?? saved.common), photo: await shrink(file) }),
    [save, saved],
  );

  // 더 이상 쓰지 않는 사진의 메모리를 돌려준다. 빼기를 취소하면 주소를 새로 만든다.
  useEffect(() => {
    const used = new Set(Object.values(saved).map((b) => b?.photo));
    for (const [photo, url] of urls.current) {
      if (used.has(photo)) continue;
      URL.revokeObjectURL(url);
      urls.current.delete(photo);
    }
  }, [saved]);

  return { saved, shown, urlOf, setPreview, save, choose };
}
