"use client";

import { cn } from "@utils/helpers";
import { Columns3CogIcon } from "lucide-react";
import * as React from "react";
import { forwardRef } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";

export const DataTableColumnSettingsButton = forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<"button">
>(({ className, ...props }, ref) => {
  const t = useTranslations();
  return (
    <button
      ref={ref}
      type={"button"}
      aria-label={t("tables.tableSettings")}
      title={t("tables.columnsAndRowsPerPage")}
      data-testid={"table-settings"}
      className={cn(
        "shrink-0 rounded-md p-2 outline-none transition-colors",
        "text-nb-gray-500 hover:text-nb-gray-900 hover:bg-neutral-200/60",
        "dark:text-nb-gray-300 dark:hover:text-nb-gray-100 dark:hover:bg-nb-gray-800/70",
        "data-[state=open]:text-nb-gray-900 dark:data-[state=open]:text-nb-gray-100 dark:data-[state=open]:bg-nb-gray-800/70",
        "focus-visible:ring-2 focus-visible:ring-netbird/50",
        className,
      )}
      {...props}
    >
      <Columns3CogIcon size={16} />
    </button>
  );
});
DataTableColumnSettingsButton.displayName = "DataTableColumnSettingsButton";
