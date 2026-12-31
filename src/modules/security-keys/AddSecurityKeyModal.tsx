"use client";

import Button from "@components/Button";
import { Callout } from "@components/Callout";
import HelpText from "@components/HelpText";
import { Input } from "@components/Input";
import { Label } from "@components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
  ModalTrigger,
} from "@components/modal/Modal";
import ModalHeader from "@components/modal/ModalHeader";
import { notify } from "@components/Notification";
import Separator from "@components/Separator";
import { useApiCall } from "@utils/api";
import { Loader2, PlusCircle, UsbIcon } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import {
  SecurityKey,
  SecurityKeyRegistrationOptions,
  SecurityKeyRequest,
} from "@/interfaces/SecurityKey";
import { User } from "@/interfaces/User";
import {
  createSecurityKeyCredential,
  registrationErrorMessage,
} from "@/modules/security-keys/registerSecurityKey";

type Props = {
  children: React.ReactNode;
  user: User;
};

export default function AddSecurityKeyModal({
  children,
  user,
}: Readonly<Props>) {
  const [open, setOpen] = useState(false);

  return (
    <Modal open={open} onOpenChange={setOpen} key={open ? 1 : 0}>
      <ModalTrigger asChild>{children}</ModalTrigger>
      <AddSecurityKeyModalContent
        user={user}
        onSuccess={() => setOpen(false)}
      />
    </Modal>
  );
}

type ContentProps = {
  user: User;
  onSuccess: () => void;
};

function AddSecurityKeyModalContent({
  user,
  onSuccess,
}: Readonly<ContentProps>) {
  const keysUrl = `/users/${user.id}/security-keys`;
  const optionsRequest = useApiCall<SecurityKeyRegistrationOptions>(
    keysUrl,
    true,
  );
  const createRequest = useApiCall<SecurityKey>(keysUrl, true);
  const { mutate } = useSWRConfig();

  const [name, setName] = useState("");
  const [step, setStep] = useState<"idle" | "pending" | "touch">("idle");
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const register = async () => {
    setError("");
    if (!window.isSecureContext || !navigator.credentials) {
      setError(
        "Security keys require WebAuthn, which the browser only offers over HTTPS.",
      );
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setStep("pending");
    try {
      const options = await optionsRequest.post(
        { rp_id: window.location.hostname },
        "/registration-options",
      );
      if (controller.signal.aborted) return;
      setStep("touch");
      const credential = await createSecurityKeyCredential(
        options,
        controller.signal,
      );
      setStep("pending");
      const payload: SecurityKeyRequest = {
        name: name.trim(),
        rp_id: options.rp_id,
        credential,
      };
      const key = await createRequest.post(payload);
      mutate(keysUrl);
      notify({
        title: "Security Key",
        description: key.approved
          ? "Security key was registered successfully"
          : "Security key was registered and waits for approval by an administrator",
      });
      onSuccess();
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(registrationErrorMessage(e));
      setStep("idle");
    }
  };

  return (
    <ModalContent maxWidthClass={"max-w-lg"}>
      <ModalHeader
        icon={<UsbIcon size={18} />}
        title={"Register Security Key"}
        description={`Register a FIDO2 security key to ${user.name || user.id}`}
        color={"netbird"}
      />

      <Separator />

      <div className={"px-8 py-6 flex flex-col gap-6"}>
        <div>
          <Label>Name</Label>
          <HelpText>An easily identifiable name for the key</HelpText>
          <Input
            placeholder={"e.g., Work YubiKey"}
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid={"security-key-name"}
          />
        </div>
        {step === "touch" && (
          <Callout variant={"info"}>Touch your security key</Callout>
        )}
        {error && (
          <Callout variant={"error"} data-testid={"security-key-error"}>
            {error}
          </Callout>
        )}
      </div>

      <ModalFooter className={"items-center"}>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>
          <Button
            variant={"primary"}
            onClick={register}
            disabled={step !== "idle" || !name.trim()}
            data-testid={"add-security-key"}
          >
            {step === "idle" ? (
              <PlusCircle size={16} />
            ) : (
              <Loader2 size={16} className={"animate-spin"} />
            )}
            Register security key
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}
