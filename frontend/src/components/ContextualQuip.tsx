import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { quips, type QuipTrigger } from "../lib/quips";

type ContextualQuipProps = {
  active: boolean;
  trigger: QuipTrigger;
};

const MAX_DISPLAYS_PER_TRIGGER = 2;
const STORAGE_KEY_PREFIX = "tnm-dashboard:quip-count";

function chooseQuip(
  trigger: QuipTrigger,
  routeKey: string,
  displayCount: number
): string | null {
  const options = quips[trigger].filter((text) => text.trim().length > 0);
  if (options.length === 0) return null;

  const seed = `${routeKey}:${trigger}`;
  let hash = 0;
  for (const character of seed) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return options[(hash + displayCount) % options.length];
}

export default function ContextualQuip({
  active,
  trigger,
}: ContextualQuipProps) {
  const location = useLocation();
  const [displayed, setDisplayed] = useState<{
    routeKey: string;
    trigger: QuipTrigger;
    message: string;
  } | null>(null);
  const attemptedDisplay = useRef<string | null>(null);
  const routeKey = location.key;
  const displayToken = `${routeKey}:${trigger}`;

  useEffect(() => {
    if (!active || attemptedDisplay.current === displayToken) return;
    const options = quips[trigger].filter((text) => text.trim().length > 0);
    if (options.length === 0) return;

    attemptedDisplay.current = displayToken;

    const catalogKey = options
      .map((option) => encodeURIComponent(option))
      .join(":");
    const storageKey = `${STORAGE_KEY_PREFIX}:${trigger}:${catalogKey}`;
    let storedCount = 0;
    try {
      storedCount = Number.parseInt(
        window.localStorage.getItem(storageKey) ?? "0",
        10
      );
    } catch {
      // Storage can be blocked (private mode); treat as a first view.
    }
    const displayCount = Number.isFinite(storedCount) ? storedCount : 0;
    if (displayCount >= MAX_DISPLAYS_PER_TRIGGER) return;

    const message = chooseQuip(trigger, routeKey, displayCount);
    if (!message) return;

    try {
      window.localStorage.setItem(storageKey, String(displayCount + 1));
    } catch {
      // Ignore storage failures; the quip still shows.
    }
    setDisplayed({ routeKey, trigger, message });
  }, [active, displayToken, routeKey, trigger]);

  if (
    !active ||
    !displayed ||
    displayed.routeKey !== routeKey ||
    displayed.trigger !== trigger
  ) {
    return null;
  }

  return (
    <span role="status" aria-live="polite">
      {" "}{displayed.message}
    </span>
  );
}
