import YarnThread from "../YarnThread";

export default function ChartSkeleton() {
  return (
    <div className="chart-skeleton" role="status" aria-label="Loading chart">
      <YarnThread className="chart-skeleton-thread" />
      <span className="chart-skeleton-line" />
      <span className="chart-skeleton-line" />
      <span className="chart-skeleton-line" />
    </div>
  );
}
