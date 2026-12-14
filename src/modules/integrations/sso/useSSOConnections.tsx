import { useOidcUser } from "@axa-fr/react-oidc";
import useFetchApi from "@utils/api";
import loadConfig from "@utils/config";
import { useMemo } from "react";
import { SSOConnection } from "@/interfaces/IdentityProvider";
import { resolveEntraConnection } from "@/modules/integrations/sso/entraConnection";

const config = loadConfig();

export const useSSOConnections = () => {
  const { oidcUser } = useOidcUser();
  const { data: ssos, isLoading: isSSOLoading } = useFetchApi<SSOConnection[]>(
    "/service/idp/sso",
    true,
    false,
    !!config.authServiceUrl,
    {
      origin: config.authServiceUrl,
      shouldRetryOnError: false,
    },
  );

  const jumpCloudConnection = useMemo(() => {
    return ssos?.find((sso) => sso.provider === "jumpcloud");
  }, [ssos]);

  const genericConnection = useMemo(() => {
    // Exclude connections derived from user profile
    return ssos?.find((sso) => sso.id !== "none");
  }, [ssos]);

  const entraConnection = useMemo(() => {
    return resolveEntraConnection(ssos, oidcUser?.sub);
  }, [ssos, oidcUser]);

  return {
    jumpCloudConnection,
    genericConnection,
    entraConnection,
    isSSOLoading,
  };
};
