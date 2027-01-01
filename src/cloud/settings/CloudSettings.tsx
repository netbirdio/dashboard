import * as React from "react";
import { InvoicesTab, InvoicesTabTrigger } from "@/cloud/invoices/InvoicesTab";
import {
  MSPActivationTab,
  MSPActivationTabTrigger,
} from "@/cloud/msp/MSPActivationTab";
import {
  NotificationsTabTrigger,
  NotificationTab,
} from "@/cloud/notifications/NotificationTab";
import {
  PlansAndBillingTab,
  PlansAndBillingTabTrigger,
} from "@/modules/billing/PlansAndBillingTab";

export const CloudSettingsTabContent = () => {
  return (
    <>
      <NotificationTab />
      <PlansAndBillingTab />
      <InvoicesTab />
      <MSPActivationTab />
    </>
  );
};

export const CloudSettingsTabTrigger = () => {
  return (
    <>
      <NotificationsTabTrigger />
      <PlansAndBillingTabTrigger />
      <InvoicesTabTrigger />
      <MSPActivationTabTrigger />
    </>
  );
};
