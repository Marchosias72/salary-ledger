import { registerSW } from 'virtual:pwa-register';

const CHECK_GAP_MS = 60_000;
const RETRY_MS = 1_000;

let registration: ServiceWorkerRegistration | undefined;
let lastCheck = 0;

/** 적던 내용이 날아가지 않도록, 입력 창이 닫히고 입력 칸에서 벗어난 뒤에 새 버전으로 바꾼다. */
function reloadWhenIdle() {
  const typing = document.activeElement?.matches('input:not([type=checkbox]), select, textarea');
  if (typing || document.querySelector('dialog[open]')) setTimeout(reloadWhenIdle, RETRY_MS);
  else window.location.reload();
}

/** 휴대폰은 앱을 닫아도 뒤에 켜 두므로, 화면으로 돌아올 때마다 새 버전이 있는지 본다. */
export function startUpdates() {
  registerSW({
    immediate: true,
    onNeedReload: reloadWhenIdle,
    onRegisteredSW: (_url, r) => {
      registration = r;
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !registration || Date.now() - lastCheck < CHECK_GAP_MS) return;
    lastCheck = Date.now();
    registration.update().catch(() => {});
  });
}

export type UpdateResult = 'latest' | 'updating' | 'failed';

/** 새 버전이 있으면 받기 시작한다. 받고 나면 앱이 저절로 다시 열린다. */
export async function checkForUpdate(): Promise<UpdateResult> {
  if (!registration) return 'failed';
  try {
    const r = await registration.update();
    const current = (r as ServiceWorkerRegistration | undefined) ?? registration;
    return current.installing || current.waiting ? 'updating' : 'latest';
  } catch {
    return 'failed';
  }
}

export const VERSION = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'long',
  timeStyle: 'short',
}).format(new Date(__BUILD_TIME__));
