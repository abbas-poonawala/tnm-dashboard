import type { KeyboardEvent, ReactNode } from "react";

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

  return (
    <div className="page-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          id={`${idPrefix}-tab-${tab.id}`}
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
