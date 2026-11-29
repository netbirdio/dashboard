import Button from "@components/Button";
import { cn } from "@utils/helpers";
import { isNetBirdCloud } from "@utils/netbird";
import { LockIcon, MailIcon } from "lucide-react";
import * as React from "react";
import { PlanFeatureAvailability } from "@/cloud/cloud-hooks/useIsFeatureLocked";
import { useTrial } from "@/cloud/cloud-hooks/useTrial";
import { useMSP } from "@/cloud/msp/contexts/MSPProvider";
import { useLoggedInUser } from "@/contexts/UsersProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { PlanTier } from "@/interfaces/Subscription";
import { LockedFeatureInfoCardProps } from "@/modules/billing/locked-feature/LockedFeatureInfoCard";
import { TrialOrUpgradeButton } from "@/modules/billing/trial/TrialOrUpgradeButton";

export enum PLAN_TEXT {
  TEAM = "billing.availableTeam",
  BUSINESS = "billing.availableBusiness",
  ENTERPRISE = "billing.availableEnterprise",
}

export const LockedFeatureContent = ({
  feature,
  isTooltip = false,
  featureText,
  isCard = false,
  offerTrial = true,
}: LockedFeatureInfoCardProps) => {
  const t = useTranslations();

  const { isMSPInTenantContext, isAccountWithMSPParent } = useMSP();
  const { isOwnerOrAdmin } = useLoggedInUser();
  const plan = PlanFeatureAvailability[feature];

  return (
    <>
      <div className={"z-10 relative"}>
        <div
          className={cn(
            "flex items-center font-normal mb-1",
            isTooltip ? "text-sm gap-1.5" : "text-base gap-2",
          )}
        >
          <LockIcon
            size={isTooltip ? 12 : 14}
            className={cn("relative", isTooltip && "-top-[1px]")}
          />
          {isNetBirdCloud()
            ? plan == PlanTier.TEAM
              ? t(PLAN_TEXT.TEAM)
              : t(PLAN_TEXT.BUSINESS)
            : t(PLAN_TEXT.ENTERPRISE)}
        </div>
        <div
          className={cn(
            "text-nb-gray-300 font-light",
            isTooltip ? "text-xs" : "",
          )}
        >
          <AvailableOnPlanText
            featureText={featureText ?? t("billing.thisFeature")}
            plan={plan}
            plural={feature === "POSTURE_CHECKS" && !!featureText}
          />
          {isCard && <br />}
          <UpgradeOrTrialText offerTrial={offerTrial} />
        </div>
      </div>
      {(isOwnerOrAdmin || !isNetBirdCloud()) && (
        <TrialOrUpgradeButton
          plan={plan}
          feature={feature}
          variant={"primary"}
          isCard={isCard}
          isTooltip={isTooltip}
          offerTrial={offerTrial}
          hidden={isAccountWithMSPParent}
        />
      )}
      {isAccountWithMSPParent && !isMSPInTenantContext && (
        <GetMSPSupportButton />
      )}
    </>
  );
};

const AvailableOnPlanText = ({
  featureText,
  plan,
  plural,
}: {
  featureText: string;
  plan: PlanTier;
  plural: boolean;
}) => {
  const t = useTranslations();

  const planName = t(
    plan === PlanTier.TEAM
      ? "billing.teamOrHigherPlan"
      : "billing.businessPlan",
  );
  if (!isNetBirdCloud()) {
    return (
      <>
        {t(
          plural
            ? "billing.featuresAvailableEnterprise"
            : "billing.featureAvailableEnterprise",
          { feature: featureText, plan: planName },
        )}
      </>
    );
  }

  return (
    <>
      {t(
        plural
          ? "billing.featuresAvailableCloud"
          : "billing.featureAvailableCloud",
        { feature: featureText, plan: planName },
      )}
    </>
  );
};

const UpgradeOrTrialText = ({
  offerTrial = true,
}: {
  offerTrial?: boolean;
}) => {
  const t = useTranslations();

  const {
    isMSPInTenantContext,
    isAccountWithMSPParent,
    mspContact,
    hasReseller,
  } = useMSP();
  const { isTrialAvailable } = useTrial();
  const { isOwnerOrAdmin } = useLoggedInUser();

  if (!isNetBirdCloud()) {
    return <></>;
  }

  if (hasReseller) {
    return <>{t("billing.contactYourAccountAdministratorToUpgradeThePlan")}</>;
  }

  if (isAccountWithMSPParent && !isMSPInTenantContext) {
    return (
      <>
        {t.rich("billing.contactYourAccountAdministratorToUpgradeThePlan2", {
          part0: (chunks) => (
            <span className={"text-nb-gray-200 font-medium"}>{chunks}</span>
          ),
          part1: () => mspContact,
        })}
      </>
    );
  }

  if (!isOwnerOrAdmin)
    return t("billing.onlyTheOwnerOrAnAdminCanUpgradeThePlan");

  if (isTrialAvailable && offerTrial)
    return t("billing.upgradeOrStartA14DayFreeTrialToAccess");

  return t(
    isMSPInTenantContext
      ? "billing.upgradeTenantFeature"
      : "billing.upgradeCurrentFeature",
  );
};

const GetMSPSupportButton = () => {
  const t = useTranslations();
  const { mspInfo, hasReseller } = useMSP();
  const mailToEmail = mspInfo?.parent_owner_email || "support@netbird.io";
  if (hasReseller) return;

  return (
    <div className={"relative top-1 min-w-[160px]"}>
      <a
        href={`mailto:${mailToEmail}?subject=Request%20for%20Assistance%3A%20Upgrade%20Plan`}
        className={"w-full"}
      >
        <Button
          size={"xs"}
          variant={"primary"}
          className={cn("w-full h-[34px]")}
        >
          <MailIcon size={15} className={"shrink-0"} />
          {t("billing.getSupport")}
        </Button>
      </a>
    </div>
  );
};
