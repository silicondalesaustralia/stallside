import { Fragment } from "react";
import { HOME_AUDIENCE } from "@/lib/home-page-copy";

export default function HomeAudienceStrip() {
  return (
    <div className="flex flex-wrap items-center justify-start gap-x-6 gap-y-3 border-y border-[var(--line)] px-6 py-5 text-xs font-medium text-[var(--field)] sm:justify-center sm:gap-x-8 sm:px-8 sm:py-6 sm:text-sm">
      {HOME_AUDIENCE.map((label, i) => (
        <Fragment key={label}>
          {i > 0 ? (
            <i aria-hidden className="hidden size-1.5 rounded-full bg-[#c38a27] lg:block" />
          ) : null}
          <span>{label}</span>
        </Fragment>
      ))}
    </div>
  );
}
