type YarnThreadProps = {
  className?: string;
};

export default function YarnThread({ className = "" }: YarnThreadProps) {
  return (
    <svg
      className={`yarn-thread ${className}`.trim()}
      viewBox="0 0 48 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 17C8 5 15 4 20 11C25 18 31 20 36 13C40 8 44 7 45 12"
        pathLength="1"
      />
    </svg>
  );
}
