export default function RouteFallback() {
  return (
    <div className="route-fallback" role="status" aria-live="polite">
      <span className="route-fallback-mark" aria-hidden="true">B</span>
      <p>Opening your workspace…</p>
    </div>
  );
}
