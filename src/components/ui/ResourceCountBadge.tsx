import Badge, { BadgeVariants } from "@components/Badge";
import { cn } from "@utils/helpers";
import { LayersIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Group } from "@/interfaces/Group";

type Props = {
  group?: Group;
  disableRedirect?: boolean;
} & React.HTMLAttributes<HTMLDivElement> &
  BadgeVariants;

export default function ResourceCountBadge({
  group,
  disableRedirect = false,
}: Props) {
  const t = useTranslations();
  const router = useRouter();
  const hasId = !!group?.id;

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (disableRedirect) return;
    if (hasId) router.push(`/group?id=${group?.id}&tab=resources`);
  };

  return (
    <Badge
      className={cn("px-3 gap-2 whitespace-nowrap", hasId && "cursor-pointer")}
      variant={"gray"}
      onClick={onClick}
      useHover={hasId}
    >
      <LayersIcon size={12} />
      {t("groups.resourcesCount", { count: group?.resources_count ?? 0 })}
    </Badge>
  );
}
