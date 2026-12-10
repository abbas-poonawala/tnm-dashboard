import { Check, Monitor, Moon, Sun } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useTheme, type Appearance } from "../context/ThemeContext";

const options: Array<{
  value: Appearance;
  label: string;
  icon: typeof Monitor;
}> = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { appearance, resolvedTheme, setAppearance } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    const selectedIndex = options.findIndex((option) => option.value === appearance);
    optionRefs.current[selectedIndex]?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [appearance, open]);

  const CurrentIcon =
    appearance === "system"
      ? Monitor
      : appearance === "light"
        ? Sun
        : Moon;
  const currentLabel =
    options.find((option) => option.value === appearance)?.label ?? "System";

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
    }
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const currentIndex = optionRefs.current.findIndex(
      (option) => option === document.activeElement
    );
    let nextIndex = currentIndex;

    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % options.length;
    else if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else if (event.key === "Tab") {
      setOpen(false);
      return;
    } else return;

    event.preventDefault();
    optionRefs.current[nextIndex]?.focus();
  }

  return (
    <div className={`theme-toggle ${className}`.trim()} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="theme-toggle-button"
        aria-label={`Appearance: ${currentLabel}. Change appearance`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={`Appearance: ${currentLabel}`}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
      >
        <CurrentIcon size={16} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={menuId}
          className="theme-menu"
          role="menu"
          aria-label="Appearance"
          onKeyDown={handleMenuKeyDown}
        >
          {options.map((option, index) => {
            const Icon = option.icon;
            const selected = appearance === option.value;
            return (
              <button
                key={option.value}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  setAppearance(option.value);
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{option.label}</span>
                {selected && <Check size={14} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      <span className="sr-only" aria-live="polite">
        {resolvedTheme === "dark" ? "Dark appearance active" : "Light appearance active"}
      </span>
    </div>
  );
}
