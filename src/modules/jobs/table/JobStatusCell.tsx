import { cn } from "@utils/helpers";
import React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Job } from "@/interfaces/Job";

type Props = {
  job: Job;
};

export default function JobStatusCell({ job }: Readonly<Props>) {
  const t = useTranslations();
  const status = job.status;

  return (
    <div
      className={cn("flex gap-2.5 items-center text-nb-gray-300 text-sm")}
      data-testid={"job-status-cell"}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          status == "pending" && "bg-yellow-400",
          status == "failed" && "bg-red-500",
          status == "succeeded" && "bg-green-500",
        )}
      ></span>
      {status == "pending" && t("common.pending")}
      {status == "failed" && t("common.failed")}
      {status == "succeeded" && t("tables.completed")}
    </div>
  );
}
