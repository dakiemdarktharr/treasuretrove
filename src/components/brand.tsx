export function TroveMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M5 7h38v12H30v23H18V19H5V7Z" fill="currentColor" />
      <circle cx="36" cy="32" r="9" fill="var(--red)" />
      <path d="M33 32h6m-3-3v6" stroke="var(--surface)" strokeWidth="2" />
      <path d="M5 25a17 17 0 0 0 9 15V25H5Z" fill="var(--sage)" />
    </svg>
  );
}
