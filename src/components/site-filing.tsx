export function SiteFiling({ className = "" }: { className?: string }) {
  return (
    <footer className={`site-filing ${className}`.trim()}>
      <span>作品集演示 · 所有业务数据均为虚构</span>
    </footer>
  );
}
