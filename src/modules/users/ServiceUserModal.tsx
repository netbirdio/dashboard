"use client";

import Button from "@components/Button";
import InlineLink from "@components/InlineLink";
import { Input } from "@components/Input";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
  ModalTrigger,
} from "@components/modal/Modal";
import ModalHeader from "@components/modal/ModalHeader";
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
import Separator from "@components/Separator";
import { IconSettings2 } from "@tabler/icons-react";
import { useApiCall } from "@utils/api";
import { ExternalLinkIcon, PlusCircle, User2 } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Role, User } from "@/interfaces/User";
import { UserRoleSelector } from "@/modules/users/UserRoleSelector";

type Props = {
  children: React.ReactNode;
};

export default function ServiceUserModal({ children }: Readonly<Props>) {
  const [modal, setModal] = useState(false);

  return (
    <Modal open={modal} onOpenChange={setModal} key={modal ? 1 : 0}>
      <ModalTrigger asChild>{children}</ModalTrigger>
      <ServiceUserModalContent onSuccess={() => setModal(false)} />
    </Modal>
  );
}

type ModalProps = {
  onSuccess?: () => void;
};

export function ServiceUserModalContent({ onSuccess }: Readonly<ModalProps>) {
  const t = useTranslations();
  const userRequest = useApiCall<User>("/users");
  const { mutate } = useSWRConfig();
  const [name, setName] = useState("");
  const [role, setRole] = useState("user");

  const create = async () => {
    notify({
      title: t("users.userCreatedNotify"),
      description: t("users.serviceUserCreatedMessage", { name }),
      promise: userRequest
        .post({
          name,
          role,
          auto_groups: [],
          is_service_user: true,
        })
        .then(() => {
          onSuccess && onSuccess();
          mutate("/users?service_user=true");
        }),
      loadingMessage: t("users.createLoading"),
    });
  };

  const isDisabled = useMemo(() => {
    return name.length === 0;
  }, [name]);

  return (
    <ModalContent flow="service_user" maxWidthClass={"max-w-lg"}>
      <ModalHeader
        icon={<IconSettings2 />}
        title={t("users.create")}
        description={t("users.serviceUserCreateDesc")}
        color={"netbird"}
      />

      <Separator />

      <div className={"px-8 py-6 flex flex-col gap-8"}>
        <div className={"flex gap-4"}>
          <div className={"w-full"}>
            <Input
              customPrefix={
                <div className={"flex items-center gap-2"}>
                  <User2 size={16} className={"text-nb-gray-300"} />
                </div>
              }
              placeholder={"John Doe"}
              value={name}
              data-testid={"service-user-name"}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={"w-[330px]"}>
            <UserRoleSelector
              value={role as Role}
              onChange={setRole}
              hideOwner={true}
            />
          </div>
        </div>
      </div>

      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            {t("common.learnMoreAbout")}
            <InlineLink
              href={"https://docs.netbird.io/how-to/access-netbird-public-api"}
              target={"_blank"}
            >
              {t("common.serviceUsers")}
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>{t("common.cancel")}</Button>
          </ModalClose>

          <Button
            variant={"primary"}
            disabled={isDisabled}
            onClick={create}
            data-testid={"create-service-user"}
          >
            <PlusCircle size={16} />
            {t("users.create")}
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}
