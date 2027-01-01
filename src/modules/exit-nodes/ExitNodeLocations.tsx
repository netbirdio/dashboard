import FullTooltip from "@components/FullTooltip";
import { ScrollArea } from "@components/ScrollArea";
import { CircleStackPill } from "@components/ui/CircleStackPill";
import * as React from "react";
import RoundedFlag from "@/assets/countries/RoundedFlag";
import { useCountries } from "@/contexts/CountryProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { ExitNodeLocation } from "@/modules/exit-nodes/exitNodeHelpers";

type Props = {
  // From getExitNodeLocations: countries primary first, every city.
  countries: string[];
  locations: ExitNodeLocation[];
};

/**
 * Overlapping flags of the countries where traffic exits, primary first;
 * hovering lists every city. Takes the locations ready-made, so it renders
 * the same in the exit nodes table and on the Control Center canvas.
 */
export default function ExitNodeLocations({
  countries,
  locations,
}: Readonly<Props>) {
  const t = useTranslations();
  const { countries: countryList } = useCountries();
  if (countries.length === 0) return null;

  const countryName = (code: string) =>
    countryList?.find((c) => c.country_code === code)?.country_name ?? code;

  return (
    <FullTooltip
      interactive={true}
      contentClassName={"p-0"}
      content={
        <div
          className={
            "text-nb-gray-300 dark:text-neutral-300 flex flex-col items-start text-sm gap-1 justify-start min-w-[200px]"
          }
        >
          <div className={"px-4 pt-3"}>
            {t.rich("exitNode.trafficExitsTooltip", {
              primary: (chunks) => (
                <span className={"text-green-500 font-semibold"}>
                  {chunks}
                </span>
              ),
              br: () => <br />,
            })}
          </div>
          <ScrollArea
            className={"max-h-[285px] overflow-y-auto flex flex-col px-4"}
          >
            <div className={"flex flex-col gap-1.5 mt-2 text-xs mb-3 w-full"}>
              {locations.map((location) => (
                <div
                  className={"rounded-full flex items-center gap-2 pr-4"}
                  key={`${location.country_code}-${location.city_name}`}
                >
                  <div
                    className={"border-2 border-nb-gray-900/50 rounded-full"}
                  >
                    <RoundedFlag country={location.country_code} size={23} />
                  </div>
                  <div className={"flex items-center whitespace-nowrap"}>
                    <span className={"font-semibold"}>
                      {countryName(location.country_code)}
                    </span>
                    {location.city_name && `, ${location.city_name}`}
                    {location.primary && (
                      <span className={"ml-2 text-nb-gray-400"}>
                        {t("exitNode.primaryLocation")}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      }
    >
      <CircleStackPill
        size={"sm"}
        circles={countries.map((code, index) => (
          <div
            key={code}
            className={"relative rounded-full hover:scale-[1.1] transition-all"}
            style={{ zIndex: countries.length - index }}
            aria-label={countryName(code)}
          >
            <RoundedFlag country={code} size={20} />
          </div>
        ))}
      />
    </FullTooltip>
  );
}
