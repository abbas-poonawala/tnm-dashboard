import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type PageTab<T extends string = string> = {
  id: T;
  label: string;
};

type PageTabsProps<T extends string> = {
  tabs: readonly PageTab<T>[];
  activeTab: T;
  onChange: (tab: T) => void;
  ariaLabel: string;
  idPrefix: string;
};

export default function PageTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  idPrefix,
}: PageTabsProps<T>) {
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState({ x: 0, width: 0, ready: false });

  const measureIndicator = useCallback(() => {
    const activeElement = tabRefs.current[activeTab];
    if (!activeElement) return;
    const nextIndicator = {
      x: activeElement.offsetLeft,
      width: activeElement.offsetWidth,
      ready: true,
    };
    setIndicator((current) =>
      current.x === nextIndicator.x &&
      current.width === nextIndicator.width &&
      current.ready === nextIndicator.ready
        ? current
        : nextIndicator
    );
  }, [activeTab]);

  useLayoutEffect(() => {
    let active = true;
    const updateIndicator = () => {
      if (active) measureIndicator();
    };

    updateIndicator();

    const resizeObserver = new ResizeObserver(updateIndicator);
    if (tabListRef.current) resizeObserver.observe(tabListRef.current);
    window.addEventListener("resize", updateIndicator);
    document.fonts?.ready.then(updateIndicator);

    return () => {
      active = false;
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateIndicator);
    };
  }, [measureIndicator, tabs]);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    onChange(nextTab.id);
    document.getElementById(`${idPrefix}-tab-${nextTab.id}`)?.focus();
  }

  const indicatorStyle = {
    transform: `translate3d(${indicator.x}px, 0, 0) scaleX(${indicator.width})`,
    opacity: indicator.ready ? 1 : 0,
  } as CSSProperties;

  return (
    <div className="page-tabs" role="tablist" aria-label={ariaLabel} ref={tabListRef}>
      <span className="page-tabs-indicator" aria-hidden="true" style={indicatorStyle} />
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          id={`${idPrefix}-tab-${tab.id}`}
          ref={(node) => {
            tabRefs.current[tab.id] = node;
          }}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-controls={`${idPrefix}-panel-${tab.id}`}
          tabIndex={activeTab === tab.id ? 0 : -1}
          className={activeTab === tab.id ? "is-active" : undefined}
          onClick={() => onChange(tab.id)}
          onKeyDown={(event) => handleTabKey(event, index)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({
  id,
  labelledBy,
  active,
  children,
}: {
  id: string;
  labelledBy: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      role="tabpanel"
      aria-labelledby={labelledBy}
      hidden={!active}
    >
      {active ? children : null}
    </div>
  );
}
