import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";

type MetricCardProps = {
  label: string;
  value: string | number;
  detail?: string;
  trend?: string;
  trendDirection?: "up" | "down" | "neutral";
};

function AnimatedMetricValue({ value }: { value: string | number }) {
  const nextValue = String(value);
  const reducedMotion = usePrefersReducedMotion();
  const [displayValue, setDisplayValue] = useState(nextValue);
  const displayValueRef = useRef(nextValue);
  const [previousValue, setPreviousValue] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (nextValue === displayValueRef.current) {
      if (reducedMotion) setPreviousValue(null);
      return;
    }
    if (reducedMotion) {
      displayValueRef.current = nextValue;
      setDisplayValue(nextValue);
      setPreviousValue(null);
      return;
    }

    setPreviousValue(displayValueRef.current);
    displayValueRef.current = nextValue;
    setDisplayValue(nextValue);

    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = window.setTimeout(() => {
      setPreviousValue(null);
      timeoutRef.current = null;
    }, 300);

    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, [nextValue, reducedMotion]);

  return (
    <p className="metric-value" aria-live="polite" aria-atomic="true">
      <span className="metric-value-stack" aria-hidden="true">
        {previousValue !== null && (
          <span key={`previous-${previousValue}`} className="metric-value-previous">
            {previousValue}
          </span>
        )}
        <span
          key={`current-${displayValue}`}
          className={
            previousValue !== null
              ? "metric-value-current is-changing"
              : "metric-value-current"
          }
        >
          {displayValue}
        </span>
      </span>
      <span className="sr-only">{nextValue}</span>
    </p>
  );
}

export default function MetricCard({
  label,
  value,
  detail,
  trend,
  trendDirection = "neutral",
}: MetricCardProps) {
  return (
    <article className="metric-card">
      <div className="metric-card-top">
        <p className="metric-label">{label}</p>

        {trend && (
          <span className={`metric-trend ${trendDirection}`}>
            {trendDirection === "up" ? (
              <ArrowUpRight size={13} aria-hidden="true" />
            ) : trendDirection === "down" ? (
              <ArrowDownRight size={13} aria-hidden="true" />
            ) : (
              <Minus size={13} aria-hidden="true" />
            )}
            <span className="metric-trend-text">{trend}</span>
          </span>
        )}
      </div>

      <AnimatedMetricValue value={value} />

      {detail && <p className="metric-detail">{detail}</p>}
    </article>
  );
}
