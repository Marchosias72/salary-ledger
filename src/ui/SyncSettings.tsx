import { useState, type FormEvent } from 'react';
import { DATA_FILE, parseRepo } from '../sync/github';
import type { Sync } from '../useSync';

const time = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function ConnectForm({ sync, repo: savedRepo, onDone }: { sync: Sync; repo?: string; onDone: () => void }) {
  const [repo, setRepo] = useState(savedRepo ?? '');
  const [token, setToken] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseRepo(repo);
    if (!parsed) {
      setError('저장소를 이름/저장소 형식으로 적어 주세요.');
      return;
    }
    setWorking(true);
    setError(null);
    const failure = await sync.connect({ repo: parsed, token: token.trim() });
    setWorking(false);
    if (failure) setError(failure.message);
    else {
      setToken('');
      onDone();
    }
  }

  return (
    <form onSubmit={submit}>
      <details>
        <summary>처음 한 번 준비하는 방법</summary>
        <ol>
          <li>
            <a href="https://github.com/new" target="_blank" rel="noreferrer">
              GitHub에서 새 저장소
            </a>
            를 <strong>Private</strong>으로 만듭니다.
          </li>
          <li>
            <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
              접근 토큰
            </a>
            을 만듭니다. Repository access는 <strong>Only select repositories</strong>에서 방금 만든 저장소만 고르고,
            권한은 <strong>Contents</strong>를 <strong>Read and write</strong>로 둡니다.
          </li>
          <li>기기마다 저장소 이름과 토큰을 아래에 적습니다.</li>
        </ol>
        <p>토큰은 비밀번호와 같습니다. 이 기기에만 저장되고 내보내기 파일에는 들어가지 않습니다.</p>
      </details>
      <div className="field">
        <label className="field-label" htmlFor="sync-repo">
          비공개 저장소
        </label>
        <input
          id="sync-repo"
          type="text"
          placeholder="이름/저장소"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="sync-token">
          접근 토큰
        </label>
        <input
          id="sync-token"
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
      </div>
      {error && (
        <p className="error" role="alert">
          연결하지 못했습니다. {error}
        </p>
      )}
      <button type="submit" className="secondary connect" disabled={working || !repo.trim() || !token.trim()}>
        {working ? '연결하는 중' : '연결'}
      </button>
    </form>
  );
}

export function SyncSettings({ sync, notify }: { sync: Sync; notify: (text: string) => void }) {
  const { info, busy, error } = sync;
  const connected = () => notify('GitHub 저장소에 연결했습니다.');
  return (
    <section>
      <h2 className="section-title">기기 동기화</h2>
      {info ? (
        <>
          <p className="hint">
            {info.repo} 저장소와 자동으로 맞춥니다.
            <br />
            {busy
              ? '맞추는 중'
              : info.lastSyncedAt
                ? `마지막으로 맞춘 시각: ${time.format(info.lastSyncedAt)}`
                : '아직 맞추지 않았습니다.'}
          </p>
          {error && !busy && (
            <p className={error.kind === 'offline' ? 'hint' : 'error'} role="status">
              {error.message}
              {error.kind === 'offline' && ' 기록은 이 기기에 저장되며, 연결되면 자동으로 맞춥니다.'}
            </p>
          )}
          <div className="data-buttons">
            <button type="button" className="secondary" disabled={busy} onClick={() => sync.sync()}>
              지금 맞추기
            </button>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                await sync.disconnect();
                notify('연결을 끊었습니다. 기록은 이 기기와 저장소에 그대로 있습니다.');
              }}
            >
              연결 끊기
            </button>
          </div>
          {error?.kind === 'auth' && <ConnectForm sync={sync} repo={info.repo} onDone={connected} />}
        </>
      ) : (
        <>
          <p className="hint">비공개 GitHub 저장소의 {DATA_FILE} 파일로 휴대폰과 컴퓨터를 맞춥니다.</p>
          <ConnectForm sync={sync} onDone={connected} />
        </>
      )}
    </section>
  );
}
