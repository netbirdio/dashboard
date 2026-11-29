import { englishTranslations, type MessageId } from "@/i18n/translate";

type Translate = (...args: Parameters<typeof englishTranslations>) => string;

const eventLabels: Record<string, MessageId> = {
  "setupkey.revoke": "activity.eventSetupkeyRevoke",
  "setupkey.delete": "activity.eventSetupkeyDelete",
  "setupkey.add": "activity.eventSetupkeyAdd",
  "peer.setupkey.add": "activity.eventPeerSetupkeyAdd",
  "setupkey.group.delete": "activity.eventSetupkeyGroupDelete",
  "setupkey.group.add": "activity.eventSetupkeyGroupAdd",
  "dashboard.login": "activity.eventDashboardLogin",
  "policy.update": "activity.eventPolicyUpdate",
  "policy.delete": "activity.eventPolicyDelete",
  "policy.add": "activity.eventPolicyAdd",
  "route.delete": "activity.eventRouteDelete",
  "route.update": "activity.eventRouteUpdate",
  "route.add": "activity.eventRouteAdd",
  "user.peer.delete": "activity.eventUserPeerDelete",
  "user.peer.add": "activity.eventUserPeerAdd",
  "user.peer.update": "activity.eventUserPeerUpdate",
  "user.join": "activity.eventUserJoin",
  "user.invite": "activity.eventUserInvite",
  "user.create": "activity.eventUserCreate",
  "user.group.add": "activity.eventUserGroupAdd",
  "user.block": "activity.eventUserBlock",
  "user.unblock": "activity.eventUserUnblock",
  "user.delete": "activity.eventUserDelete",
  "user.group.delete": "activity.eventUserGroupDelete",
  "user.role.update": "activity.eventUserRoleUpdate",
  "user.approve": "activity.eventUserApprove",
  "user.reject": "activity.eventUserReject",
  "user.password.change": "activity.eventUserPasswordChange",
  "user.invite.link.create": "activity.eventUserInviteLinkCreate",
  "user.invite.link.accept": "activity.eventUserInviteLinkAccept",
  "user.invite.link.regenerate": "activity.eventUserInviteLinkRegenerate",
  "user.invite.link.delete": "activity.eventUserInviteLinkDelete",
  "service.user.create": "activity.eventServiceUserCreate",
  "service.user.delete": "activity.eventServiceUserDelete",
  "peer.group.delete": "activity.eventPeerGroupDelete",
  "peer.group.add": "activity.eventPeerGroupAdd",
  "peer.login.expire": "activity.eventPeerLoginExpire",
  "peer.ssh.disable": "activity.eventPeerSshDisable",
  "peer.ssh.enable": "activity.eventPeerSshEnable",
  "peer.login.expiration.disable": "activity.eventPeerLoginExpirationDisable",
  "peer.login.expiration.enable": "activity.eventPeerLoginExpirationEnable",
  "peer.rename": "activity.eventPeerRename",
  "peer.approve": "activity.eventPeerApprove",
  "peer.ip.update": "activity.eventPeerIpUpdate",
  "peer.user.add": "activity.eventPeerUserAdd",
  "group.add": "activity.eventGroupAdd",
  "group.delete": "activity.eventGroupDelete",
  "group.update": "activity.eventGroupUpdate",
  "account.create": "activity.eventAccountCreate",
  "account.setting.peer.login.expiration.update":
    "activity.eventAccountSettingPeerLoginExpirationUpdate",
  "account.setting.peer.login.expiration.enable":
    "activity.eventAccountSettingPeerLoginExpirationEnable",
  "account.setting.peer.login.expiration.disable":
    "activity.eventAccountSettingPeerLoginExpirationDisable",
  "account.network.range.update": "activity.eventAccountNetworkRangeUpdate",
  "nameserver.group.add": "activity.eventNameserverGroupAdd",
  "nameserver.group.delete": "activity.eventNameserverGroupDelete",
  "nameserver.group.update": "activity.eventNameserverGroupUpdate",
  "personal.access.token.create": "activity.eventPersonalAccessTokenCreate",
  "personal.access.token.delete": "activity.eventPersonalAccessTokenDelete",
  "integration.create": "activity.eventIntegrationCreate",
  "integration.delete": "activity.eventIntegrationDelete",
  "integration.update": "activity.eventIntegrationUpdate",
  "integration.enable": "activity.eventIntegrationEnable",
  "integration.disable": "activity.eventIntegrationDisable",
  "integration.disable-by-system": "activity.eventIntegrationDisableBySystem",
  "dns.setting.disabled.management.group.add":
    "activity.eventDnsSettingDisabledManagementGroupAdd",
  "dns.setting.disabled.management.group.delete":
    "activity.eventDnsSettingDisabledManagementGroupDelete",
  "posture.check.updated": "activity.eventPostureCheckUpdated",
  "posture.check.created": "activity.eventPostureCheckCreated",
  "posture.check.deleted": "activity.eventPostureCheckDeleted",
  "transferred.owner.role": "activity.eventTransferredOwnerRole",
  "integrated-validator.api.created":
    "activity.eventIntegratedValidatorApiCreated",
  "integrated-validator.api.updated":
    "activity.eventIntegratedValidatorApiUpdated",
  "integrated-validator.api.deleted":
    "activity.eventIntegratedValidatorApiDeleted",
  "integrated-validator.api.enabled":
    "activity.eventIntegratedValidatorApiEnabled",
  "integrated-validator.api.disabled":
    "activity.eventIntegratedValidatorApiDisabled",
  "integrated-validator.api.disabled-by-system":
    "activity.eventIntegratedValidatorApiDisabledBySystem",
  "integrated-validator.host-check.approved":
    "activity.eventIntegratedValidatorHostCheckApproved",
  "integrated-validator.host-check.denied":
    "activity.eventIntegratedValidatorHostCheckDenied",
  "integrated-validator.peer.compliance-bypassed":
    "activity.eventIntegratedValidatorPeerComplianceBypassed",
  "integrated-validator.peer.compliance-bypass-revoked":
    "activity.eventIntegratedValidatorPeerComplianceBypassRevoked",
  "resource.group.add": "activity.eventResourceGroupAdd",
  "resource.group.delete": "activity.eventResourceGroupDelete",
  "service.peer.expose": "activity.eventServicePeerExpose",
  "service.peer.unexpose": "activity.eventServicePeerUnexpose",
  "service.peer.expose.expire": "activity.eventServicePeerExposeExpire",
  "network.resource.create": "activity.eventNetworkResourceCreate",
  "network.resource.update": "activity.eventNetworkResourceUpdate",
  "network.resource.delete": "activity.eventNetworkResourceDelete",
  "network.router.create": "activity.eventNetworkRouterCreate",
  "network.router.delete": "activity.eventNetworkRouterDelete",
  "network.router.update": "activity.eventNetworkRouterUpdate",
  "network.create": "activity.eventNetworkCreate",
  "network.delete": "activity.eventNetworkDelete",
  "network.update": "activity.eventNetworkUpdate",
  "peer.job.create": "activity.eventPeerJobCreate",
  "account.settings.extra.flow.group.remove":
    "activity.eventAccountSettingsExtraFlowGroupRemove",
  "account.settings.extra.flow.group.add":
    "activity.eventAccountSettingsExtraFlowGroupAdd",
  "identityprovider.create": "activity.eventIdentityproviderCreate",
  "identityprovider.update": "activity.eventIdentityproviderUpdate",
  "identityprovider.delete": "activity.eventIdentityproviderDelete",
  "service.create": "activity.eventServiceCreate",
  "service.update": "activity.eventServiceUpdate",
  "service.delete": "activity.eventServiceDelete",
  "reseller.msp.created": "activity.eventResellerMspCreated",
  "reseller.activated": "activity.eventResellerActivated",
  "reseller.msp.deleted": "activity.eventResellerMspDeleted",
  "reseller.msp.unlinked": "activity.eventResellerMspUnlinked",
  "reseller.msp.invite.requested": "activity.eventResellerMspInviteRequested",
  "reseller.msp.invite.accepted": "activity.eventResellerMspInviteAccepted",
  "reseller.msp.invite.declined": "activity.eventResellerMspInviteDeclined",
  "reseller.msp.updated": "activity.eventResellerMspUpdated",
};

const categoryLabels: Record<string, MessageId> = {
  setupkey: "activity.categorySetupkey",
  peer: "activity.categoryPeer",
  dashboard: "activity.categoryDashboard",
  policy: "activity.categoryPolicy",
  route: "activity.categoryRoute",
  user: "activity.categoryUser",
  "service.user": "activity.categoryServiceUser",
  group: "activity.categoryGroup",
  account: "activity.categoryAccount",
  nameserver: "activity.categoryNameserver",
  personal: "activity.categoryPersonal",
  integration: "activity.categoryIntegration",
  posture: "activity.categoryPosture",
  transferred: "activity.categoryTransferred",
  "integrated-validator": "activity.categoryIntegratedValidator",
  resource: "activity.categoryResource",
  service: "activity.categoryService",
  network: "activity.categoryNetwork",
  identityprovider: "activity.categoryIdentityprovider",
  reseller: "activity.categoryReseller",
};

export function getActivityLabel(
  code: string,
  fallback: string,
  t: Translate = englishTranslations,
): string {
  return Object.hasOwn(eventLabels, code) ? t(eventLabels[code]) : fallback;
}

export function getActivityCategory(
  group: string,
  t: Translate = englishTranslations,
): string {
  if (group === "dns") return "DNS";
  return Object.hasOwn(categoryLabels, group)
    ? t(categoryLabels[group])
    : group;
}
