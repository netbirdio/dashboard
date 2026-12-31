"use client";

import { ModalContent } from "@components/modal/Modal";
import React from "react";
import { User } from "@/interfaces/User";
import SecurityKeysSection from "@/modules/security-keys/SecurityKeysSection";

type Props = {
  user: User;
};

export function SecurityKeysModalContent({ user }: Readonly<Props>) {
  return (
    <ModalContent maxWidthClass={"max-w-5xl"} className={"pb-8"}>
      <SecurityKeysSection user={user} />
    </ModalContent>
  );
}
