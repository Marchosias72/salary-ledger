import type { AppData } from '../logic/budget';
import { createInitialData } from '../logic/initialData';
import { parseBackup } from '../logic/validate';
import { checkRepo, readFile, SyncError, writeFile, type Target } from './github';
import { mergeData, same } from './merge';

export type SyncState = Target & {
  /** 마지막으로 맞춘 내용. 처음 연결한 직후에는 null */
  base: AppData | null;
  lastSyncedAt: number | null;
};

export type SyncStore = {
  read: () => Promise<{ data: AppData; sync: SyncState | null }>;
  /** 맞추는 동안 새로 적은 내용을 지키면서 결과를 저장한다. 그 사이 연결이 끊겼으면 null */
  commit: (snapshot: AppData, merged: AppData, target: Target) => Promise<AppData | null>;
};

const MAX_ATTEMPTS = 4;

/** 한 번 맞춘다. 연결되어 있지 않으면 null, 아니면 이 기기의 새 데이터를 돌려준다. */
export async function syncOnce(store: SyncStore): Promise<AppData | null> {
  for (let attempt = 1; ; attempt++) {
    const { data, sync } = await store.read();
    if (!sync) return null;
    // 저장소가 나중에 공개로 바뀌어도 지출을 올리지 않도록 매번 확인한다.
    const [file] = await Promise.all([readFile(sync), checkRepo(sync)]);
    let merged = data;
    let changed = true;
    if (file) {
      let remote: AppData;
      try {
        remote = parseBackup(file.text);
      } catch (error) {
        throw new SyncError('other', `저장소의 파일을 읽을 수 없습니다. ${(error as Error).message}`);
      }
      merged = sync.base
        ? mergeData(sync.base, data, remote)
        : // 새 기기는 빈 가계부에서 출발한 것으로 보고, 설정이 다르면 저장소를 따른다.
          mergeData(createInitialData(), data, remote, 'remote');
      changed = !same(merged, remote);
    }

    if (changed) {
      try {
        await writeFile(sync, JSON.stringify(merged, null, 1), file?.sha);
      } catch (error) {
        if (error instanceof SyncError && error.kind === 'conflict' && attempt < MAX_ATTEMPTS) continue;
        throw error;
      }
    }
    return store.commit(data, merged, sync);
  }
}
