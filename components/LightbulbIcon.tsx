export default function LightbulbIcon({
  size = 16,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className ? `shrink-0 ${className}` : "shrink-0"}
      aria-hidden="true"
    >
      <rect x="11" y="2" width="2" height="3.2" rx="1" />
      <rect
        x="4.5"
        y="4.8"
        width="2"
        height="3.2"
        rx="1"
        transform="rotate(-45 4.5 4.8)"
      />
      <rect
        x="18.1"
        y="3.4"
        width="2"
        height="3.2"
        rx="1"
        transform="rotate(45 18.1 3.4)"
      />
      <rect x="2" y="11" width="3.2" height="2" rx="1" />
      <rect x="18.8" y="11" width="3.2" height="2" rx="1" />
      <path d="M12 6.5C8.96 6.5 6.5 8.96 6.5 12C6.5 13.98 7.55 15.71 9.12 16.68C9.36 16.83 9.5 17.09 9.5 17.37V18.2H14.5V17.37C14.5 17.09 14.64 16.83 14.88 16.68C16.45 15.71 17.5 13.98 17.5 12C17.5 8.96 15.04 6.5 12 6.5Z" />
      <path d="M9.5 19.5H14.5V20C14.5 21.38 13.38 22.5 12 22.5C10.62 22.5 9.5 21.38 9.5 20V19.5Z" />
    </svg>
  );
}
