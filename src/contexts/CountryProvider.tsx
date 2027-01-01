import useFetchApi from "@utils/api";
import React, { useCallback } from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { getCountryName } from "@/i18n/country-name";
import { useDashboardLocale } from "@/i18n/LocaleProvider";
import { Country } from "@/interfaces/Country";
import { Peer } from "@/interfaces/Peer";

type Props = {
  children: React.ReactNode;
};

const CountryContext = React.createContext(
  {} as {
    countries: Country[] | undefined;
    isLoading: boolean;
    getRegionByPeer: (peer: Peer) => string;
    getRegionText: (
      country_code: string,
      city_name: string,
      subdivision_code?: string,
    ) => string;
  },
);

export default function CountryProvider({ children }: Props) {
  const { isRestricted } = usePermissions();
  const { t } = useDashboardLocale();

  const getRegionByPeer = (peer: Peer) => t("common.unknown");
  const getRegionText = (
    country_code: string,
    city_name: string,
    subdivision_code?: string,
  ) => t("common.unknown");

  return isRestricted ? (
    <CountryContext.Provider
      value={{
        countries: [],
        isLoading: false,
        getRegionByPeer,
        getRegionText,
      }}
    >
      {children}
    </CountryContext.Provider>
  ) : (
    <CountryProviderContent>{children}</CountryProviderContent>
  );
}

function CountryProviderContent({ children }: Props) {
  const { locale, t } = useDashboardLocale();
  const { data: countries, isLoading } = useFetchApi<Country[]>(
    "/locations/countries",
    true,
    false,
  );

  const getRegionText = useCallback(
    (country_code: string, city_name: string, subdivision_code?: string) => {
      if (!countries) return t("common.unknown");
      const country = countries.find((c) => c.country_code === country_code);
      if (!country) return t("common.unknown");
      const parts = [
        getCountryName(country.country_code, country.country_name, locale),
      ];
      if (subdivision_code) parts.push(subdivision_code);
      if (city_name) parts.push(city_name);
      return parts.join(", ");
    },
    [countries, locale, t],
  );

  const getRegionByPeer = useCallback(
    (peer: Peer) => {
      return getRegionText(peer.country_code, peer.city_name);
    },
    [getRegionText],
  );

  return (
    <CountryContext.Provider
      value={{ countries, isLoading, getRegionByPeer, getRegionText }}
    >
      {children}
    </CountryContext.Provider>
  );
}

export const useCountries = () => {
  return React.useContext(CountryContext);
};
