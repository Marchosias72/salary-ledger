import { useState } from 'react';
import { checkForUpdate, VERSION, type UpdateResult } from '../update';

const MESSAGES: Record<UpdateResult, string> = {
  latest: '최신 버전입니다.',
  updating: '새 버전을 받고 있습니다. 잠시 뒤 앱이 다시 열립니다.',
  failed: '확인하지 못했습니다. 인터넷 연결을 확인하고 앱을 완전히 닫았다가 다시 열어 주세요.',
};

export function AppVersion() {
  const [message, setMessage] = useState('');
  return (
    <section>
      <h2 className="section-title">앱 버전</h2>
      <p className="hint">{VERSION}에 만든 버전</p>
      <button
        type="button"
        className="secondary"
        onClick={async () => {
          setMessage('확인하는 중');
          setMessage(MESSAGES[await checkForUpdate()]);
        }}
      >
        새 버전 확인
      </button>
      <p className="hint" role="status">
        {message}
      </p>
    </section>
  );
}
