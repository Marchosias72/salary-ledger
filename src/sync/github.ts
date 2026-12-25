/** 비공개 GitHub 저장소의 파일 하나를 읽고 쓴다. */

const API = 'https://api.github.com';
export const DATA_FILE = 'ledger.json';

export type Target = { repo: string; token: string };
export type RemoteFile = { text: string; sha: string };

export type SyncErrorKind = 'offline' | 'auth' | 'setup' | 'conflict' | 'other';

export class SyncError extends Error {
  constructor(
    readonly kind: SyncErrorKind,
    message: string,
  ) {
    super(message);
  }
}

/** 'https://github.com/이름/저장소' 또는 '이름/저장소'에서 '이름/저장소'만 꺼낸다. */
export function parseRepo(input: string): string | null {
  const path = input
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '');
  return /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(path) ? path : null;
}

export function encode(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export const decode = (base64: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

async function request(target: Target, path: string, body?: unknown): Promise<Response> {
  if (!/^\w+$/.test(target.token)) throw new SyncError('auth', '토큰 형식이 올바르지 않습니다.');
  try {
    return await fetch(`${API}/repos/${target.repo}${path}`, {
      method: body ? 'PUT' : 'GET',
      // GitHub 응답은 60초 동안 캐시되므로, 다른 기기의 변경을 놓치지 않게 항상 새로 받는다.
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${target.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new SyncError('offline', '인터넷에 연결되어 있지 않습니다.');
  }
}

function failure(status: number): SyncError {
  if (status === 401) return new SyncError('auth', '토큰이 만료되었거나 잘못되었습니다. 새 토큰으로 다시 연결해 주세요.');
  if (status === 403 || status === 429) {
    return new SyncError('auth', 'GitHub가 요청을 거절했습니다. 토큰의 Contents 권한이 Read and write인지 확인해 주세요.');
  }
  if (status >= 500) return new SyncError('offline', 'GitHub에 일시적인 문제가 있습니다.');
  return new SyncError('other', `GitHub 요청에 실패했습니다. (${status})`);
}

/** 저장소가 있고 비공개인지 확인한다. */
export async function checkRepo(target: Target): Promise<void> {
  const response = await request(target, '');
  if (response.status === 404) {
    throw new SyncError('setup', '저장소를 찾을 수 없습니다. 이름과, 토큰이 이 저장소를 선택했는지 확인해 주세요.');
  }
  if (!response.ok) throw failure(response.status);
  const repo = (await response.json()) as { private?: boolean };
  if (repo.private !== true) {
    throw new SyncError('setup', '공개 저장소입니다. 지출이 공개되지 않도록 비공개 저장소만 연결할 수 있습니다.');
  }
}

/** 파일이 아직 없으면 null */
export async function readFile(target: Target): Promise<RemoteFile | null> {
  const response = await request(target, `/contents/${DATA_FILE}`);
  if (response.status === 404) return null;
  if (!response.ok) throw failure(response.status);
  let file = (await response.json()) as { content: string; encoding: string; sha: string };
  const { sha } = file;
  if (file.encoding !== 'base64') {
    // 1MB가 넘는 파일은 내용이 비어 오므로 따로 받는다.
    const blob = await request(target, `/git/blobs/${sha}`);
    if (!blob.ok) throw failure(blob.status);
    file = (await blob.json()) as typeof file;
  }
  return { text: decode(file.content), sha };
}

/** sha는 방금 읽은 파일의 것. 그 사이 다른 기기가 저장했으면 conflict 오류가 난다. */
export async function writeFile(target: Target, text: string, sha: string | undefined): Promise<void> {
  const response = await request(target, `/contents/${DATA_FILE}`, {
    message: '가계부 동기화',
    content: encode(text),
    ...(sha && { sha }),
  });
  if (response.status === 409 || response.status === 422) {
    throw new SyncError('conflict', '다른 기기와 동시에 저장했습니다. 잠시 뒤 다시 맞춥니다.');
  }
  if (response.status === 404) {
    throw new SyncError('auth', '저장소에 쓸 수 없습니다. 토큰의 Contents 권한이 Read and write인지 확인해 주세요.');
  }
  if (!response.ok) throw failure(response.status);
}
