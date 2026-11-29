import Card from "@components/Card";
import { SmallBadge } from "@components/ui/SmallBadge";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import { getAvatarStyle } from "@utils/avatar";
import { cn, generateColorFromUser } from "@utils/helpers";
import dayjs from "dayjs";
import { AlertCircle, ArrowUpRight, Cog, PlusIcon, XIcon } from "lucide-react";
import React, { useMemo } from "react";
import { useUsers } from "@/contexts/UsersProvider";
import { formatDateTooltip } from "@/i18n/date-time";
import { useDashboardLocale } from "@/i18n/LocaleProvider";
import { ActivityEvent } from "@/interfaces/ActivityEvent";
import { User } from "@/interfaces/User";
import ActivityDescription from "@/modules/activity/ActivityDescription";
import ActivityTypeIcon from "@/modules/activity/ActivityTypeIcon";
import { getColorFromCode } from "@/modules/activity/utils";

export type ActionColor = "green" | "red" | "blue-darker" | "netbird";

const ActionIcons: Record<ActionColor, React.ReactNode> = {
  green: <PlusIcon size={12} />,
  red: <XIcon size={12} />,
  "blue-darker": <ArrowUpRight size={12} />,
  netbird: <AlertCircle size={12} />,
};

export const ActivityEntryRow = ({ event }: { event: ActivityEvent }) => {
  const { t, locale } = useDashboardLocale();
  const { users } = useUsers();

  const getActivityUser = () => {
    let user;
    const findFromCurrentUsers = users?.find(
      (user) => user.id === event.initiator_id,
    );
    if (findFromCurrentUsers) {
      user = findFromCurrentUsers;
      return user;
    }

    // Check if user has an email & name
    if (event?.initiator_email && event?.initiator_name) {
      return {
        id: event.initiator_id,
        email: event.initiator_email,
        name: event.initiator_name,
      } as User;
    }

    return undefined;
  };

  const user = getActivityUser();

  const color = useMemo(() => {
    return getColorFromCode(event.activity_code);
  }, [event.activity_code]);

  const isExternal = !!event?.meta?.external;

  return (
    <div className={"flex items-start gap-6 relative max-w-[735px] pb-10"}>
      <VerticalLine />

      <div
        className={cn(
          "w-10 h-10 shrink-0 relative rounded-full border-0 bg-nb-gray-800 dark:bg-nb-gray-900 border-nb-gray-800 flex items-center justify-center uppercase text-sm font-medium text-nb-gray-300",
        )}
      >
        <ActivityTypeIcon code={event.activity_code} />
        <div
          className={cn(
            "w-6 h-6 absolute -right-1 -bottom-1 bg-nb-gray-930 rounded-full flex items-center justify-center border-4 border-nb-gray-950",
            color == "red" &&
              "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-500 ",
            color == "green" &&
              "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400 ",
            color == "blue-darker" &&
              "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-500 ",
            color == "netbird" &&
              "bg-netbird-100 text-netbird-700 dark:bg-netbird-950 dark:text-netbird-500",
          )}
        >
          {color && ActionIcons[color as ActionColor]}
        </div>
      </div>

      <div className={"flex flex-col w-full gap-2"}>
        <div className={"flex justify-between"}>
          <div>
            <div className={"flex items-center gap-2"}>
              <div
                className={
                  "initials-avatar w-4 h-4 rounded-full flex items-center justify-center text-neutral-700 dark:text-white uppercase text-[9px] font-medium bg-nb-gray-900"
                }
                style={getAvatarStyle(generateColorFromUser(user))}
              >
                {!user?.name && !user?.id && <Cog size={12} />}
                {user?.name?.charAt(0) || user?.id?.charAt(0)}
              </div>

              <span className={"text-sm text-nb-gray-200"}>
                <TextWithTooltip
                  text={user?.name || user?.id || t("activity.system")}
                  maxChars={20}
                />
              </span>
              <span className={"text-sm text-nb-gray-400 font-light"}>
                <TextWithTooltip text={user?.email || ""} maxChars={20} />
              </span>
              {isExternal && (
                <span className={"flex items-center"}>
                  <SmallBadge
                    text={t("activity.external")}
                    variant={"sky"}
                    className={
                      "text-[10px] py-[0.2rem] px-1.5 rounded-full leading-none -top-0"
                    }
                  />
                </span>
              )}
            </div>
          </div>

          <span
            className={"flex gap-2 items-center text-nb-gray-400 text-xs mr-1"}
          >
            <div className={"h-1 w-1 bg-nb-gray-700 rounded-full"}></div>
            {locale === "en"
              ? dayjs(event?.timestamp).format("MMM D, YYYY [at] h:mm:s A")
              : formatDateTooltip(new Date(event.timestamp), locale)}
          </span>
        </div>

        <Card
          className={
            "w-full relative bg-white dark:bg-nb-gray-925 border-nb-gray-800 dark:border-nb-gray-900 text-sm text-nb-gray-300 flex flex-col px-4 pt-3 pb-3"
          }
        >
          <div className={"flex gap-4"}>
            <div
              className={
                "flex items-center text-nb-gray-300 text-sm leading-[2]"
              }
            >
              <ActivityDescription event={event} />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

function VerticalLine() {
  return (
    <div
      className={
        "absolute left-0 top-0 translate-y-12 h-[56%] bg-nb-gray-700 dark:bg-nb-gray-900/50 w-[2px] ml-[20px] z-0"
      }
    ></div>
  );
}
