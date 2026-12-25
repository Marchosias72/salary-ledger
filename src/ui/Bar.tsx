export function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  const percent = max > 0 ? Math.min(100, (value / max) * 100) : value > 0 ? 100 : 0;
  return (
    <div className={`bar ${tone}`} aria-hidden="true">
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}
