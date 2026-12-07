import type { ReactNode } from "react";

export type StatCardTone = "green" | "amber" | "neutral";

type StatCardProps = {
  label: string;
  value: ReactNode;
  valueClassName?: string;
  subValue?: ReactNode;
  unit?: string;
  unitAccent?: boolean;
  icon: ReactNode;
  tone?: StatCardTone;
  footer?: ReactNode;
};

export default function StatCard({
  label,
  value,
  valueClassName,
  subValue,
  unit,
  unitAccent = false,
  icon,
  tone = "green",
  footer,
}: StatCardProps) {
  const iconContainerClass =
    tone === "amber"
      ? "bg-[#FBBF24]/40 text-[#F59E0B]"
      : tone === "neutral"
        ? "bg-[#E5E9E4] text-[#414941]"
        : "bg-[#C2DC80]/40 text-[#4B6515]";

  const blurClass =
    tone === "amber" ? "bg-[#FBBF24]/50" : "bg-[#C2DC80]/50";

  return (
    <article className="relative flex min-h-[124px] flex-col justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
      <div className="relative z-[1] flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
            {label}
          </span>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <strong
              className={`font-bold leading-none text-[#181D1A] ${
                valueClassName ?? "text-[28px]"
              }`}
            >
              {value}
            </strong>
            {unit ? (
              <span
                className={`text-xs ${
                  unitAccent
                    ? "font-semibold text-[#204E2B]"
                    : "font-normal text-[#414941]"
                }`}
              >
                {unit}
              </span>
            ) : null}
          </div>
          {subValue ? (
            <div className="mt-1 text-xs font-semibold text-[#4B6515]">
              {subValue}
            </div>
          ) : null}
        </div>

        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm ${iconContainerClass}`}
        >
          {icon}
        </span>
      </div>

      {footer ? (
        <div className="relative z-[1] mt-3 text-[11px] font-medium text-[#414941]">
          {footer}
        </div>
      ) : null}

      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -right-4 -bottom-4 h-16 w-16 rounded-full blur-xl ${blurClass}`}
      />
    </article>
  );
}
