import Badge from "@components/Badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@components/Tooltip";
import { Clock } from "lucide-react";
import { useTranslations } from "@/i18n/LocaleProvider";

type Props = {
  loginExpired: boolean;
};
export default function LoginExpiredBadge({ loginExpired }: Props) {
  const t = useTranslations();
  return loginExpired ? (
    <Tooltip delayDuration={1}>
      <TooltipTrigger>
        <Badge variant={"yellow"} className={"px-2"}>
          <Clock size={12} />
          {t("components.loginRequired")}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <div className={"text-nb-gray-300 dark:text-neutral-300 text-xs"}>
          {t.rich("components.loginExpiredHelp", {
            br: () => <br />,
          })}
        </div>
      </TooltipContent>
    </Tooltip>
  ) : null;
}
