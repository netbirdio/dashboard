import Button from "@components/Button";
import { Callout } from "@components/Callout";
import { Checkbox } from "@components/Checkbox";
import HelpText from "@components/HelpText";
import { Label } from "@components/Label";
import { Modal, ModalContent, ModalFooter } from "@components/modal/Modal";
import ModalHeader from "@components/modal/ModalHeader";
import Separator from "@components/Separator";
import { LockIcon } from "lucide-react";
import * as React from "react";
import { useState } from "react";
import { useDashboardLocale, useTranslations } from "@/i18n/LocaleProvider";
import {
  CertificateInfo,
  CertificatePromptInfo,
  isUsableFingerprint,
} from "./useRDPCertificateHandler";

type Props = {
  open: boolean;
  certificateInfo: CertificatePromptInfo | null;
  onAccept: (remember: boolean) => void;
  onReject: () => void;
};

export const RDPCertificateModal = ({
  open,
  certificateInfo,
  onAccept,
  onReject,
}: Props) => {
  const t = useTranslations();
  const [rememberCertificate, setRememberCertificate] = useState(false);
  if (!certificateInfo) return null;
  const { hostname, certificate, isChange } = certificateInfo;
  const displayHostname = certificate.hostnameUnavailable
    ? t("common.unknown")
    : hostname;
  const issuer = certificate.parseFailed
    ? t("remoteAccess.certificateParseFailed")
    : certificate.issuer?.replace("CN=", "") ?? "";

  return (
    <Modal open={open} onOpenChange={undefined}>
      <ModalContent maxWidthClass={"max-w-2xl"} showClose={false}>
        <ModalHeader
          icon={<LockIcon size={18} />}
          title={t("remoteAccess.rdpCertificate")}
          description={displayHostname}
          color={"netbird"}
        />
        <Separator />

        <div className={"px-8 py-6 flex flex-col gap-6"}>
          {isChange && (
            <Callout variant={"warning"}>
              {t("remoteAccess.certificateChanged")}
            </Callout>
          )}

          <div>
            <Label>{t("remoteAccess.certificateDetails")}</Label>
            <HelpText>{t("remoteAccess.certificateUnverified")}</HelpText>
            <CertificateDetailsList certificate={certificate} />
          </div>

          <label className={"flex items-center space-x-3 cursor-pointer"}>
            <Checkbox
              id="remember-cert"
              checked={rememberCertificate}
              variant={"tableCell"}
              onCheckedChange={(checked) =>
                setRememberCertificate(checked === true)
              }
            />
            <div className={"font-normal text-sm text-nb-gray-200"}>
              {t.rich("remoteAccess.alwaysTrust", {
                issuer,
                host: displayHostname,
                name: (chunks) => (
                  <span
                    className={"text-nb-gray-100 dark:text-white font-medium"}
                  >
                    {chunks}
                  </span>
                ),
              })}
            </div>
          </label>
        </div>

        <ModalFooter className={"items-center"}>
          <div className={"flex gap-3 w-full justify-end"}>
            <Button variant={"secondary"} onClick={onReject}>
              {t("common.cancel")}
            </Button>
            <Button
              variant={"primary"}
              onClick={() => onAccept(rememberCertificate)}
            >
              {t("remoteAccess.acceptAndContinue")}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

const CertificateDetailsList = ({
  certificate,
}: {
  certificate: CertificateInfo;
}) => {
  const { t, locale } = useDashboardLocale();
  if (!certificate) return null;

  return (
    <div
      className={
        "bg-nb-gray-930 border border-nb-gray-900 rounded-md mt-3 flex flex-col py-3 px-4 gap-2"
      }
    >
      <CertificateDetailsListItem
        label={t("remoteAccess.issuer")}
        value={
          certificate.parseFailed
            ? t("remoteAccess.certificateParseFailed")
            : certificate.issuer || t("remoteAccess.notAvailable")
        }
      />
      <CertificateDetailsListItem
        label={t("remoteAccess.subject")}
        value={
          certificate.parseFailed
            ? t("remoteAccess.certificateParseFailed")
            : certificate.subject || t("remoteAccess.notAvailable")
        }
      />
      <CertificateDetailsListItem
        label={t("remoteAccess.validFrom")}
        value={
          certificate.validFrom
            ? new Date(certificate.validFrom).toLocaleString(locale)
            : t("remoteAccess.notAvailable")
        }
      />
      <CertificateDetailsListItem
        label={t("remoteAccess.validTo")}
        value={
          certificate.validTo
            ? new Date(certificate.validTo).toLocaleString(locale)
            : t("remoteAccess.notAvailable")
        }
      />
      <CertificateDetailsListItem
        label={t("remoteAccess.keySize")}
        value={
          certificate.keySize
            ? t("remoteAccess.keySizeBits", { size: certificate.keySize })
            : t("remoteAccess.notAvailable")
        }
      />
      <CertificateDetailsListItem
        label={t("common.serialNumber")}
        value={certificate.serialNumber || t("remoteAccess.notAvailable")}
      />
      <CertificateDetailsListItem
        label={t("remoteAccess.fingerprint")}
        value={
          isUsableFingerprint(certificate.fingerprint)
            ? certificate.fingerprint
            : certificate.fingerprint
            ? t("remoteAccess.fingerprintCalculationFailed")
            : t("remoteAccess.notAvailable")
        }
      />
    </div>
  );
};

const CertificateDetailsListItem = ({
  label,
  value,
}: {
  label: string;
  value: string;
}) => {
  return (
    <div key={label} className={"flex justify-between text-xs gap-10"}>
      <span className={"font-mono text-nb-gray-200 w-[200px]"}>{label}:</span>
      <span className={"font-mono text-nb-gray-300 break-all text-left w-full"}>
        {value}
      </span>
    </div>
  );
};
