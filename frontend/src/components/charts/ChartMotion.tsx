import type { ComponentProps } from "react";
import {
  Area,
  Bar,
  Line,
  Pie,
  Scatter,
  Tooltip,
  Treemap,
  type EasingInput,
} from "recharts";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

const EASING = "cubic-bezier(0.22,1,0.36,1)" as const;
const DATA_DURATION = 450;
const TOOLTIP_DURATION = 150;

type AnimationProps = {
  isAnimationActive?: boolean | "auto";
  animationDuration?: number;
  animationEasing?: EasingInput;
};

function withMotion<T extends AnimationProps>(
  props: T,
  reducedMotion: boolean,
  duration: number
) {
  return {
    ...props,
    isAnimationActive: reducedMotion ? false : (props.isAnimationActive ?? true),
    animationDuration: duration,
    animationEasing: EASING,
  };
}

export function ChartBar(props: ComponentProps<typeof Bar>) {
  const reducedMotion = usePrefersReducedMotion();
  return <Bar {...withMotion(props, reducedMotion, DATA_DURATION)} />;
}

export function ChartLine(props: ComponentProps<typeof Line>) {
  const reducedMotion = usePrefersReducedMotion();
  return <Line {...withMotion(props, reducedMotion, DATA_DURATION)} />;
}

export function ChartArea(props: ComponentProps<typeof Area>) {
  const reducedMotion = usePrefersReducedMotion();
  return <Area {...withMotion(props, reducedMotion, DATA_DURATION)} />;
}

export function ChartScatter(props: ComponentProps<typeof Scatter>) {
  const reducedMotion = usePrefersReducedMotion();
  return <Scatter {...withMotion(props, reducedMotion, DATA_DURATION)} />;
}

export function ChartPie(props: ComponentProps<typeof Pie>) {
  const reducedMotion = usePrefersReducedMotion();
  return <Pie {...withMotion(props, reducedMotion, DATA_DURATION)} />;
}

export function ChartTreemap(props: ComponentProps<typeof Treemap>) {
  const reducedMotion = usePrefersReducedMotion();
  return <Treemap {...withMotion(props, reducedMotion, DATA_DURATION)} />;
}

export function ChartTooltip(props: ComponentProps<typeof Tooltip>) {
  const reducedMotion = usePrefersReducedMotion();
  const motionProps = withMotion(props, reducedMotion, TOOLTIP_DURATION);

  return (
    <Tooltip
      {...motionProps}
      wrapperStyle={{
        ...props.wrapperStyle,
        transition: reducedMotion
          ? undefined
          : `transform ${TOOLTIP_DURATION}ms ${EASING}, opacity ${TOOLTIP_DURATION}ms ${EASING}`,
      }}
    />
  );
}
