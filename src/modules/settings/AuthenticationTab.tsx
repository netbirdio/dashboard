import Button from "@components/Button";
import FancyToggleSwitch from "@components/FancyToggleSwitch";
import FullTooltip from "@components/FullTooltip";
import HelpText from "@components/HelpText";
import InlineLink from "@components/InlineLink";
import { Input } from "@components/Input";
import { Label } from "@components/Label";
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/Select";
import Separator from "@components/Separator";
import { SmallBadge } from "@components/ui/SmallBadge";
import {
  rebaseExpiration,
  resolveExpiration,
  shouldResetDraft,
} from "@hooks/resolveExpiration";
import { useExpirationState } from "@hooks/useExpirationState";
import { formatTime, TimeRange } from "@hooks/useTimeFormatter";
import * as Tabs from "@radix-ui/react-tabs";
import { IconDevicesCheck } from "@tabler/icons-react";
import { useApiCall } from "@utils/api";
import { cn } from "@utils/helpers";
import { isNetBirdCloud } from "@utils/netbird";
import {
  CalendarClock,
  ExternalLinkIcon,
  KeyRound,
  ShieldUserIcon,
  TimerResetIcon,
  UsersRoundIcon,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { AccountMFASettings } from "@/cloud/mfa/AccountMFASettings";
import {
  SignInDomainsSettings,
  useCanViewSignInDomains,
} from "@/cloud/sign-in-domains/SignInDomainsSettings";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useHasChanges } from "@/hooks/useHasChanges";
import { Account } from "@/interfaces/Account";
import { LockedFeatureBadge } from "@/modules/billing/locked-feature/LockedFeatureBadge";
import { useIntegrations } from "@/modules/integrations/edr/useIntegrations";

type Props = {
  account: Account;
};

const LOGIN_RANGE: TimeRange = ["hours", "days"];
const INACTIVITY_RANGE: TimeRange = ["minutes", "hours", "days"];
const toDisplay = ({ value, time }: { value: string; time: string }) => ({
  value,
  unit: time,
});

export default function AuthenticationTab({ account }: Readonly<Props>) {
  const { permission } = usePermissions();
  const canViewSignInDomains = useCanViewSignInDomains();

  const { mutate } = useSWRConfig();

  // Check if any mdm & edr integration is enabled
  const { isAnyIntegrationEnabled, activeIntegrationName } = useIntegrations();

  /**
   * Peer approval enabled
   */
  const [peerApproval, setPeerApproval] = useState<boolean>(() => {
    try {
      return account?.settings?.extra?.peer_approval_enabled || false;
    } catch (error) {
      return false;
    }
  });

  /**
   * User approval required
   */
  const [userApprovalRequired, setUserApprovalRequired] = useState<boolean>(
    () => {
      try {
        return account?.settings?.extra?.user_approval_required || false;
      } catch (error) {
        return false;
      }
    },
  );

  // Local MFA (UI only, not wired to the backend yet)
  const [isLocalMFAEnabled, setIsLocalMFAEnabled] = useState<boolean>(() => {
    try {
      return account?.settings?.local_mfa_enabled || false;
    } catch (error) {
      return false;
    }
  });

  // Account picker on peer SSO login
  const [selectAccount, setSelectAccount] = useState<boolean>(
    account.settings?.peer_login_select_account_enabled ?? false,
  );

  // Peer Expiration
  const [
    loginExpiration,
    setLoginExpiration,
    expiresIn,
    setExpiresIn,
    expireInterval,
    setExpireInterval,
  ] = useExpirationState({
    enabled: account.settings.peer_login_expiration_enabled,
    expirationInSeconds: account.settings.peer_login_expiration || 86400,
    timeRange: LOGIN_RANGE,
  });

  // Peer Inactivity Expiration
  const [
    peerInactivityExpirationEnabled,
    setPeerInactivityExpirationEnabled,
    peerInactivityExpiresIn,
    setPeerInactivityExpiresIn,
    peerInactivityExpireInterval,
    setPeerInactivityExpireInterval,
  ] = useExpirationState({
    enabled: account.settings.peer_inactivity_expiration_enabled,
    expirationInSeconds: account.settings.peer_inactivity_expiration ?? 600,
    timeRange: INACTIVITY_RANGE,
  });

  /**
   * Save changes
   */
  const saveRequest = useApiCall<Account>("/accounts/" + account.id);

  const [savedLogin, setSavedLogin] = useState({
    enabled: account.settings.peer_login_expiration_enabled,
    seconds: account.settings.peer_login_expiration || 86400,
    value: expiresIn,
    unit: expireInterval,
  });
  const login = resolveExpiration("login", savedLogin, {
    enabled: loginExpiration,
    value: expiresIn,
    unit: expireInterval,
  });

  const [savedInactivity, setSavedInactivity] = useState({
    enabled: account.settings.peer_inactivity_expiration_enabled,
    seconds: account.settings.peer_inactivity_expiration ?? 600,
    value: peerInactivityExpiresIn,
    unit: peerInactivityExpireInterval,
  });
  const inactivity = resolveExpiration("inactivity", savedInactivity, {
    enabled: loginExpiration && peerInactivityExpirationEnabled,
    value: peerInactivityExpiresIn,
    unit: peerInactivityExpireInterval,
  });

  const changes = [
    peerApproval,
    userApprovalRequired,
    isLocalMFAEnabled,
    selectAccount,
  ];
  const { hasChanges: hasOtherChanges, updateRef } = useHasChanges(changes);

  // The expiration fields are compared with what the saved values would send,
  // so a rebase onto a newer account does not read as an edit.
  const loginBaseline = resolveExpiration("login", savedLogin, savedLogin);
  const inactivityBaseline = resolveExpiration("inactivity", savedInactivity, {
    ...savedInactivity,
    enabled: savedLogin.enabled && savedInactivity.enabled,
  });
  const hasChanges =
    hasOtherChanges ||
    login.enabled !== loginBaseline.enabled ||
    login.seconds !== loginBaseline.seconds ||
    inactivity.enabled !== inactivityBaseline.enabled ||
    inactivity.seconds !== inactivityBaseline.seconds;

  // A second save while one is pending could land first and be overwritten by
  // the older request, so Save waits for the pending one to settle.
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  const canSave =
    hasChanges &&
    !isSaving &&
    permission.settings.update &&
    !("error" in login) &&
    !("error" in inactivity);

  // The latest drafts, so a save that finishes later can tell what was edited
  // while its request was in flight.
  const draft = {
    login: { enabled: loginExpiration, value: expiresIn, unit: expireInterval },
    inactivity: {
      enabled: loginExpiration && peerInactivityExpirationEnabled,
      value: peerInactivityExpiresIn,
      unit: peerInactivityExpireInterval,
    },
  };
  // Another admin may change the expiration settings while this tab is open.
  // When the account delivers different values, the fields without an unsaved
  // edit follow it; a field with an edit keeps its draft.
  const serverLogin = {
    enabled: account.settings.peer_login_expiration_enabled,
    seconds: account.settings.peer_login_expiration || 86400,
  };
  const serverInactivity = {
    enabled: account.settings.peer_inactivity_expiration_enabled,
    seconds: account.settings.peer_inactivity_expiration ?? 600,
  };
  const serverKey = JSON.stringify([serverLogin, serverInactivity]);
  const [seenServerKey, setSeenServerKey] = useState(serverKey);
  if (seenServerKey !== serverKey) {
    setSeenServerKey(serverKey);
    const rebasedLogin = rebaseExpiration(
      savedLogin,
      draft.login,
      serverLogin,
      toDisplay(formatTime(serverLogin.seconds, LOGIN_RANGE)),
    );
    if (rebasedLogin) {
      setSavedLogin(rebasedLogin.saved);
      setLoginExpiration(rebasedLogin.draft.enabled);
      setExpiresIn(rebasedLogin.draft.value);
      setExpireInterval(rebasedLogin.draft.unit);
    }
    const rebasedInactivity = rebaseExpiration(
      savedInactivity,
      { ...draft.inactivity, enabled: peerInactivityExpirationEnabled },
      serverInactivity,
      toDisplay(formatTime(serverInactivity.seconds, INACTIVITY_RANGE)),
    );
    if (rebasedInactivity) {
      setSavedInactivity(rebasedInactivity.saved);
      setPeerInactivityExpirationEnabled(rebasedInactivity.draft.enabled);
      setPeerInactivityExpiresIn(rebasedInactivity.draft.value);
      setPeerInactivityExpireInterval(rebasedInactivity.draft.unit);
    }
    // Turning session expiration off turns the inactivity switch off, as the
    // click handler does, so the form shows what Save will send.
    if (rebasedLogin && !rebasedLogin.draft.enabled) {
      setPeerInactivityExpirationEnabled(false);
    }
    // The inactivity switch cannot be changed while session expiration is
    // off, so when the account turns it back on, the switch follows the
    // account again instead of keeping the forced off state.
    if (rebasedLogin?.draft.enabled && !draft.login.enabled) {
      setPeerInactivityExpirationEnabled(
        (rebasedInactivity?.saved ?? savedInactivity).enabled,
      );
    }
  }

  const latestDraft = useRef(draft);
  const latestServerKey = useRef(serverKey);
  useEffect(() => {
    latestDraft.current = draft;
    latestServerKey.current = serverKey;
  });

  const saveChanges = async () => {
    if (!canSave || savingRef.current) return;
    const submitted = draft;
    savingRef.current = true;
    setIsSaving(true);

    const request = saveRequest.put({
      id: account.id,
      settings: {
        ...account.settings,
        peer_login_expiration_enabled: login.enabled,
        peer_login_expiration: login.seconds,
        peer_inactivity_expiration_enabled: inactivity.enabled,
        peer_inactivity_expiration: inactivity.seconds,
        extra: {
          ...account.settings?.extra,
          peer_approval_enabled: isAnyIntegrationEnabled ? false : peerApproval,
          user_approval_required: userApprovalRequired,
        },
        local_mfa_enabled: isLocalMFAEnabled,
        peer_login_select_account_enabled: selectAccount,
      },
    } as Account);

    notify({
      title: "Save Authentication Settings",
      description: "Authentication settings successfully saved.",
      promise: request,
      loadingMessage: "Saving the authentication settings...",
    });

    request
      .then(async () => {
        updateRef(changes);
        if (latestServerKey.current !== serverKey) {
          // The account changed while the request ran, so this render's
          // values are not what the server holds now. Keep Save off until the
          // refetched account has been rebased onto the form.
          await mutate("/accounts").catch(() => {});
          return;
        }
        setSavedLogin(login);
        if (
          shouldResetDraft(login, submitted.login, latestDraft.current.login)
        ) {
          setExpiresIn(login.value);
          setExpireInterval(login.unit);
        }
        setSavedInactivity(inactivity);
        if (
          shouldResetDraft(
            inactivity,
            submitted.inactivity,
            latestDraft.current.inactivity,
          )
        ) {
          setPeerInactivityExpiresIn(inactivity.value);
          setPeerInactivityExpireInterval(inactivity.unit);
        }
        mutate("/accounts");
      })
      // A failed request is reported by the notification.
      .catch(() => {})
      .finally(() => {
        savingRef.current = false;
        setIsSaving(false);
      });
  };

  return (
    <Tabs.Content value={"authentication"}>
      <div className={"p-default py-6 max-w-2xl"}>
        <div className={"flex items-start justify-between -mt-1"}>
          <div>
            <h1>Authentication</h1>
            <Paragraph className={"block"}>
              Control how peers and users authenticate.{" "}
              <InlineLink
                href={
                  "https://docs.netbird.io/how-to/enforce-periodic-user-authentication"
                }
                target={"_blank"}
              >
                Learn more
                <ExternalLinkIcon size={12} />
              </InlineLink>
            </Paragraph>
          </div>

          <Button
            variant={"primary"}
            disabled={!canSave}
            onClick={saveChanges}
            data-testid={"save-authentication-settings"}
          >
            Save Changes
          </Button>
        </div>

        <div
          className={"flex flex-col gap-6 w-full mt-8 mb-3"}
          data-auth-setting={"toggles"}
        >
          <FullTooltip
            content={
              <div className={"text-xs max-w-sm"}>
                Peer approval is disabled because the {activeIntegrationName}{" "}
                integration is enabled. If you want to enable peer approval,
                please disable first the {activeIntegrationName} integration.
              </div>
            }
            disabled={!isAnyIntegrationEnabled}
          >
            <div className={"w-full"} data-auth-setting={"peer-approval"}>
              <LockedFeatureBadge
                featureText={"Peer approval"}
                feature={"DEVICE_APPROVALS"}
                disabled={peerApproval}
              >
                <FancyToggleSwitch
                  value={peerApproval}
                  onChange={setPeerApproval}
                  data-testid={"peer-approval"}
                  label={
                    <>
                      <IconDevicesCheck size={15} />
                      Peer Approval
                    </>
                  }
                  disabled={
                    isAnyIntegrationEnabled || !permission.settings.update
                  }
                  helpText={"Require peers to be approved by an administrator."}
                />
              </LockedFeatureBadge>
            </div>
          </FullTooltip>

          <div className={"flex flex-col"}>
            <FancyToggleSwitch
              value={userApprovalRequired}
              onChange={setUserApprovalRequired}
              data-testid={"user-approval-required"}
              label={
                <>
                  <ShieldUserIcon size={15} />
                  User Approval Required
                </>
              }
              helpText={
                <>
                  Require manual approval for new users joining via <br />
                  domain matching. Users will be blocked until approved.
                </>
              }
              disabled={!permission.settings.update}
            />
          </div>

          {!account.settings.local_auth_disabled &&
          account.settings.embedded_idp_enabled ? (
            <div className={"flex flex-col"}>
              <FancyToggleSwitch
                value={isLocalMFAEnabled}
                onChange={setIsLocalMFAEnabled}
                data-testid={"local-mfa-enabled"}
                label={
                  <>
                    <KeyRound size={15} />
                    Enable Local MFA
                    <SmallBadge
                      text={"Beta"}
                      variant={"sky"}
                      className={"text-[9px] leading-none py-[3px] px-[5px]"}
                      textClassName={"top-0"}
                    />
                  </>
                }
                helpText={
                  <>
                    Require multi-factor authentication for users
                    <br />
                    authenticating with local credentials.
                  </>
                }
                disabled={!permission.settings.update}
              />
            </div>
          ) : null}

          <div
            className={"flex flex-col"}
            data-auth-setting={"peer-session-expiration"}
          >
            <FancyToggleSwitch
              value={loginExpiration}
              onChange={(state) => {
                setLoginExpiration(state);
                !state && setPeerInactivityExpirationEnabled(false);
              }}
              data-testid={"peer-login-expiration"}
              label={
                <>
                  <TimerResetIcon size={15} />
                  Peer Session Expiration
                </>
              }
              helpText={
                <>
                  Request periodic re-authentication of peers <br />
                  registered with SSO.
                </>
              }
              disabled={!permission.settings.update}
            />

            <div
              className={cn(
                "border border-nb-gray-900 border-t-0 rounded-b-md bg-nb-gray-940 px-[1.28rem] pt-3 pb-5 flex flex-col gap-4 mx-[0.25rem]",
                !loginExpiration || !permission.settings.update
                  ? "opacity-50 pointer-events-none"
                  : "bg-nb-gray-930/80",
              )}
            >
              <div className={cn("flex justify-between gap-10 mt-2")}>
                <div className={"w-full"}>
                  <Label
                    id={"peer-login-expiration-label"}
                    htmlFor={"peer-login-expiration-input"}
                  >
                    Session Expiration
                  </Label>
                  <HelpText id={"peer-login-expiration-help"}>
                    Time after which every peer added with SSO login will
                    require re-authentication.
                  </HelpText>
                </div>
                <div
                  className={
                    "w-full grid grid-cols-[100px_1fr] content-start gap-x-3 [&>p]:col-span-2 [&>p]:row-start-2"
                  }
                >
                  <Input
                    placeholder={"7"}
                    maxWidthClass={"min-w-[100px]"}
                    min={expireInterval === "days" ? 1 / 24 : 1}
                    step="any"
                    error={"error" in login ? login.error : undefined}
                    disabled={!loginExpiration || !permission.settings.update}
                    id={"peer-login-expiration-input"}
                    aria-describedby={"peer-login-expiration-help"}
                    data-testid={"peer-login-expiration-input"}
                    max={expireInterval === "days" ? 180 : 4320}
                    className={"w-full"}
                    value={expiresIn}
                    type={"number"}
                    onChange={(e) => setExpiresIn(e.target.value)}
                  />
                  <Select
                    disabled={!loginExpiration || !permission.settings.update}
                    value={expireInterval}
                    onValueChange={(v) => setExpireInterval(v)}
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-labelledby={
                        "peer-login-expiration-label peer-login-expiration-select-value"
                      }
                      aria-describedby={"peer-login-expiration-help"}
                      data-testid={"peer-login-expiration-select"}
                    >
                      <div className={"flex items-center gap-3"}>
                        <CalendarClock
                          size={15}
                          className={"text-nb-gray-300"}
                        />
                        <SelectValue
                          placeholder="Select interval..."
                          id={"peer-login-expiration-select-value"}
                          data-testid={"peer-login-expiration-select-value"}
                        />
                      </div>
                    </SelectTrigger>
                    <SelectContent
                      data-testid={"peer-login-expiration-select-content"}
                    >
                      <SelectItem value="days">Days</SelectItem>
                      <SelectItem value="hours">Hours</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <FancyToggleSwitch
                variant={"blank"}
                value={peerInactivityExpirationEnabled}
                onChange={setPeerInactivityExpirationEnabled}
                data-testid={"peer-inactivity-expiration"}
                label={<>Require login after disconnect</>}
                disabled={!permission.settings.update}
                helpText={
                  <>
                    Enable to require authentication after users disconnect from
                    management for the configured period of time.
                  </>
                }
              />
              <div
                className={cn(
                  "flex justify-between gap-10",
                  !peerInactivityExpirationEnabled &&
                    "opacity-50 pointer-events-none",
                )}
              >
                <div className={"w-full"}>
                  <Label
                    id={"peer-inactivity-expiration-label"}
                    htmlFor={"peer-inactivity-expiration-input"}
                  >
                    Inactivity Expiration
                  </Label>
                  <HelpText id={"peer-inactivity-expiration-help"}>
                    Time a peer can stay disconnected from management before
                    re-authentication is required. Set to 0 to require it
                    immediately.
                  </HelpText>
                </div>
                <div
                  className={
                    "w-full grid grid-cols-[100px_1fr] content-start gap-x-3 [&>p]:col-span-2 [&>p]:row-start-2"
                  }
                >
                  <Input
                    placeholder={"10"}
                    maxWidthClass={"min-w-[100px]"}
                    min={0}
                    step="any"
                    error={"error" in inactivity ? inactivity.error : undefined}
                    disabled={
                      !loginExpiration ||
                      !peerInactivityExpirationEnabled ||
                      !permission.settings.update
                    }
                    id={"peer-inactivity-expiration-input"}
                    aria-describedby={"peer-inactivity-expiration-help"}
                    data-testid={"peer-inactivity-expiration-input"}
                    className={"w-full"}
                    value={peerInactivityExpiresIn}
                    type={"number"}
                    onChange={(e) => setPeerInactivityExpiresIn(e.target.value)}
                  />
                  <Select
                    disabled={
                      !loginExpiration ||
                      !peerInactivityExpirationEnabled ||
                      !permission.settings.update
                    }
                    value={peerInactivityExpireInterval}
                    onValueChange={(v) => setPeerInactivityExpireInterval(v)}
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-labelledby={
                        "peer-inactivity-expiration-label peer-inactivity-expiration-select-value"
                      }
                      aria-describedby={"peer-inactivity-expiration-help"}
                      data-testid={"peer-inactivity-expiration-select"}
                    >
                      <div className={"flex items-center gap-3"}>
                        <CalendarClock
                          size={15}
                          className={"text-nb-gray-300"}
                        />
                        <SelectValue
                          placeholder="Select interval..."
                          id={"peer-inactivity-expiration-select-value"}
                          data-testid={
                            "peer-inactivity-expiration-select-value"
                          }
                        />
                      </div>
                    </SelectTrigger>
                    <SelectContent
                      data-testid={"peer-inactivity-expiration-select-content"}
                    >
                      <SelectItem
                        value="days"
                        data-testid={"peer-inactivity-expiration-select-days"}
                      >
                        Days
                      </SelectItem>
                      <SelectItem
                        value="hours"
                        data-testid={"peer-inactivity-expiration-select-hours"}
                      >
                        Hours
                      </SelectItem>
                      <SelectItem
                        value="minutes"
                        data-testid={
                          "peer-inactivity-expiration-select-minutes"
                        }
                      >
                        Minutes
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>

          <div
            className={"flex flex-col"}
            data-auth-setting={"peer-login-select-account"}
          >
            <FancyToggleSwitch
              value={selectAccount}
              onChange={setSelectAccount}
              data-testid={"peer-login-select-account"}
              label={
                <>
                  <UsersRoundIcon size={15} />
                  Show Account Picker on Peer Login
                </>
              }
              helpText={
                <>
                  Let users pick their account at the identity provider <br />
                  instead of pre-filling it. Required for Microsoft Entra ID.
                </>
              }
              disabled={!permission.settings.update}
            />
          </div>
        </div>
      </div>

      {isNetBirdCloud() && (
        <>
          <Separator />
          <div className={"p-default py-8 pb-0 max-w-2xl"}>
            <div className={"max-w-6xl"}>
              <AccountMFASettings />
            </div>
          </div>
        </>
      )}

      {canViewSignInDomains && (
        <>
          <Separator />
          <div className={"p-default py-8 max-w-2xl"}>
            <div className={"max-w-6xl"}>
              <SignInDomainsSettings />
            </div>
          </div>
        </>
      )}
    </Tabs.Content>
  );
}
