export default function ChartSkeleton() {
  return (
    <div className="chart-skeleton" role="status" aria-label="Loading chart">
      <span className="chart-skeleton-line" />
      <span className="chart-skeleton-line" />
      <span className="chart-skeleton-line" />
    </div>
  );
}
