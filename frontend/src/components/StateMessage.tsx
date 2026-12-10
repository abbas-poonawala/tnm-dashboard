import type { ReactNode } from "react";
import YarnThread from "./YarnThread";

type StateMessageProps = {
  variant: "loading" | "error" | "empty";
  children: ReactNode;
  title?: string;
  announce?: boolean;
};

export default function StateMessage({
  variant,
  children,
  title,
  announce = true,
}: StateMessageProps) {
  if (variant === "error") {
    return (
      <div className="data-error" role="alert">
        {title ? (
          <>
            <p>{title}</p>
            <p>{children}</p>
          </>
        ) : (
          children
        )}
      </div>
    );
  }

  return (
    <p
      className={`data-message is-${variant}`}
      role={variant === "loading" && announce ? "status" : undefined}
    >
      <YarnThread
        key={variant}
        className={`data-message-thread data-message-thread--${variant}`}
      />
      <span>{children}</span>
    </p>
  );
}
