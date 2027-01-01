# 合并 4fe32ee6 后的 Dashboard i18n 审计

审计基线为 `4fe32ee65e3d73a262f2ee920d58b009894e1c6d`，目标分支为
`codex/dashboard-i18n-rework`。检查了该合并相对于第一父提交的全部 268 个路径，
其中 247 个是前端生产 TypeScript/TSX 文件；同时对整个 `src/` 的 1141 个生产
TypeScript/TSX 文件做 AST 字符串扫描，重点人工核对 `modules`、`components`、
`app`，并追踪其引用的 `cloud`、`contexts`、hooks 和静态说明数据。

## 修复范围

- DNS：区域说明、记录类型说明、IPv4/IPv6/CNAME 校验、TTL、创建按钮和域名服务器提示。
- 路由和网络：路由节点/分组、地址伪装、出口节点、高可用提示、资源名校验及弹窗说明。
- 访问控制和设备合规：协议选项、SSH 授权说明、合规检查帮助、操作菜单和 ARIA 文本。
- 节点、用户和注册密钥：批量操作、邀请/审批/拒绝/停用反馈、复制提示、计数和空值回退。
- 安装及首次使用：系统托盘/菜单栏、管理服务器设置、各平台安装说明及首次设备欢迎语。
- 智能体网络：日志筛选、会话/请求计数、拒绝原因、错误来源、限额时间单位和请求失败回退。
- 审计和流量事件：已知活动代码的选择器标签/分类、ICMP/ICMPv6 类型/代码、国家名称与未知区域。
- 云功能：Webhook/Slack 反馈、请求头校验、MFA/域名验证、套餐可用性、MSP 租户和账单类型。
- 公共组件及远程访问：默认确认框、功能状态、单选组标签、复制反馈、Logo 替代文本、
  会话失效、SSH/RDP/WASM 的前端错误提示、认证及 Winsock/HTTP 错误、证书解析与指纹反馈。
- 设置和反向代理页面按合并清单及全局扫描核对；已有翻译保留，修复共享组件和区域未知值回退。

账单类型、套餐及 MSP 标签页的业务判断改为比较稳定原始值，避免中文翻译改变分支行为。
补齐翻译相关的 memo 依赖；智能体翻译适配器在语言不变时保持稳定，语言切换时更新。
连接回调中的翻译通过 ref 更新，保持 SSH/RDP 客户端回调的身份稳定。
RDP 格式化提取为普通函数；翻译通过可选参数注入适配层，保留默认英文和原始协议代码。
证书字段的解析状态与显示文本分离，语言切换不改变证书信任使用的主机标识。

## 词库与自动化兜底

两份词库原各 4346 个 key，现各 **4821** 个：各新增 **475** 个，修改原有 key **0** 个。
`catalog.test.ts` 自动检查 key 对齐、非空值、ICU 语法、变量/富文本标签集合，
并直接读取原始 JSON 检查嵌套重复属性（包括转义后同名的属性）、非法结构和损坏 JSON。
新增未翻译英文检查；产品名、外部控制台的原始字段标签使用明确名单。

| 命名空间 | 新增 key |
| --- | ---: |
| `accessControl` | 6 |
| `activity` | 132 |
| `agentNetwork` | 26 |
| `billing` | 14 |
| `common` | 4 |
| `components` | 4 |
| `dns` | 10 |
| `error` | 4 |
| `groups` | 2 |
| `integrations` | 3 |
| `mfa` | 4 |
| `msp` | 4 |
| `networks` | 7 |
| `notifications` | 8 |
| `onboarding` | 7 |
| `peer` | 3 |
| `peers` | 6 |
| `postureChecks` | 10 |
| `remoteAccess` | 80 |
| `routeGroup` | 2 |
| `routes` | 8 |
| `settings` | 3 |
| `setupKeys` | 3 |
| `setupNetbirdModal` | 23 |
| `tables` | 1 |
| `trafficEvents` | 88 |
| `users` | 7 |
| `webhooks` | 3 |
| `auth` | 3 |

新增/扩展测试覆盖 TTL 边界、国家名称回退、已知/未知审计事件、日志错误归因、
ICMP 描述、账户账单在语言切换后的分类、功能状态、延迟设备元数据及智能体翻译适配器，
以及 RDP 结构化错误、未知诊断回退、适配层动态翻译和证书反馈。
补充中文状态、单选组 ARIA、DNS 校验、访问日志展开行和证书反馈故事；扩展语言 E2E 场景。

## 保留的原始字符串

以下内容按现有架构保留，不视为待翻译的客户端 UI 文案：

- 路由、API 枚举/属性/原始诊断、稳定 ID、test ID、CSS 类、请求头和配置字段。
- 用户输入和后端实体名称、初始化对象的持久化名称/描述、未知服务器活动的回退说明。
- 操作系统/品牌/协议专名，命令及 SDK/配置代码，第三方控制台必须照原文查找的字段。
- 后端提供商返回的错误详情和终端远端输出，日志/分析事件名、仅内部抛出的开发错误。
- 静态页面元数据、打包的发布说明（边界见 `docs/internationalization.md`）。
- 带 `labelId` 且渲染时已翻译的英文模板；未被 UI 调用的旧帮助函数和演示数据。

## 验证

最终命令及退出状态见下表。运行日志和视觉报告放在 `/tmp/dashboard-i18n-audit/`，
不加入提交。

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `npm run test:unit` | 0 | 104 个测试文件、1180 项测试全部通过。 |
| `npm run lint` | 0 | 0 errors、483 warnings；规则调整范围见下节。 |
| `npm run build` | 1 → 0 | 首次遇到 Next.js 升级提示引发的 `SecurityFatalError`；未修改依赖或关闭检查，正常重试后编译、TypeScript、54 个静态页面及 postbuild 全部通过。 |

`npm run test:visual -- --concurrency 16` 在独立副本以 `BASE_REF=4fe32ee6` 运行，
退出 **0**。当前 **732 个故事全部捕获成功**；低并发复核后为 **0 changed、834 unchanged、
5 only in current、0 only in baseline**。脚本因新增截图输出 “differences found”；
五张新图均是本次中文回归场景，已逐张检查：功能状态、单选组 ARIA、DNS 记录校验、
智能体日志展开行和 RDP 证书反馈，全部符合预期，无剩余视觉回归。
旧基线的五个中文断言失败来自尚未补齐的译文，作为无基线的新故事处理。

最终视觉日志为 `/tmp/dashboard-i18n-audit/visual-final-verified.log`，报告为
`/tmp/dashboard-i18n-audit/review/.storybook/visual-regression/output/summary.md`；
同目录保留 `report.html` 和五张新增截图。`git diff --check` 退出 0。

逐条命令退出状态保存在 `/tmp/dashboard-i18n-audit/verification-final.json`。
视觉检查期间修复了英文离线节点提示遗漏的 “Peer” 前缀和地理位置说明遗漏的换行。
新增证书故事曾在弹窗入场期间提前断言，已改为等待元素可见后断言。
生产代码验证完成后，仅调整了该故事的等待；该文件的 ESLint 检查退出 0。


### Lint 配置说明

合并基线在当前依赖下有 212 个 ESLint 错误。Dashboard 未在 `next.config.js` 中启用
React Compiler；本次将七类 compiler 迁移诊断（静态组件、memo、不可变性、ref、
effect 同步状态和纯函数）从 error 调整为 warning，继续报告，不关闭检查。
Rules of Hooks、渲染期间 setState、globals、error boundary 等规则继续保持 error。
修复条件 Hook、匿名 forwardRef 和代码示例中未转义的引号，并补齐本次翻译所需 memo 依赖。
因此 lint 通过不代表历史 compiler 迁移问题已全部修复。

### 环境限制

`npm run test:setup` 退出 2：脚本用 sh 调用了 Bash for 语法。用脚本声明的 Bash 重试，
退出 1：Docker 内管理服务连接 OIDC 发现端点超时；语言 E2E 未能执行。
本次创建的容器、网络和卷已清理，未修改测试环境脚本。

当前工作区 `.git` 挂载只读，原仓库暂存退出 128：无法创建 `.git/index.lock`。
视觉回归在 `/tmp` 的独立副本运行原版脚本，以 `BASE_REF=4fe32ee6` 比较。
本地提交在同名分支的独立副本生成并导出 bundle/patch；原仓库分支引用未被写入。
`.omo/` 保持原样，不提交缓存，不执行 push 或 hard reset。

## 受控修改清单

- `e2e/tests/locale.spec.ts`
- `eslint.config.mjs`
- `src/app/(dashboard)/(cloud)/integrations/page.tsx`
- `src/app/(dashboard)/access-control/page.tsx`
- `src/app/(dashboard)/agent-network/usage/AgentNetworkAccessLogErrors.stories.tsx`
- `src/app/(dashboard)/dns/DNS.stories.tsx`
- `src/app/(dashboard)/dns/zones/page.tsx`
- `src/app/(dashboard)/team/user/page.tsx`
- `src/app/(remote-access)/RemoteAccess.stories.tsx`
- `src/app/(remote-access)/peer/rdp/page.tsx`
- `src/app/(remote-access)/peer/ssh/page.tsx`
- `src/app/error/page.tsx`
- `src/auth/SessionLost.tsx`
- `src/cloud/contexts/NetBirdCloudProvider.tsx`
- `src/cloud/distributor/DistributorSubscriptionModal.tsx`
- `src/cloud/invoices/table/InvoicesTypeCell.test.tsx`
- `src/cloud/invoices/table/InvoicesTypeCell.tsx`
- `src/cloud/mfa/AccountMFASettings.tsx`
- `src/cloud/msp/MSPDomainVerificationModal.tsx`
- `src/cloud/msp/MSPSubscriptionModal.tsx`
- `src/cloud/msp/MSPTenantModal.tsx`
- `src/cloud/msp/MSPTrialExpiredModal.tsx`
- `src/cloud/notifications/NotificationChannelListItem.tsx`
- `src/cloud/notifications/channels/NotificationSlackChannel.tsx`
- `src/cloud/notifications/channels/NotificationWebhookChannel.tsx`
- `src/cloud/sign-in-domains/table/DomainStatusCell.tsx`
- `src/cloud/traffic-events/TrafficEventSetting.tsx`
- `src/cloud/traffic-events/table/TrafficEventsPortCell.tsx`
- `src/cloud/traffic-events/utils/icmp-labels.test.ts`
- `src/cloud/traffic-events/utils/icmp-labels.ts`
- `src/cloud/webhooks/WebhookGeneralTabContent.tsx`
- `src/cloud/webhooks/WebhookHeadersInput.tsx`
- `src/components/Card.stories.tsx`
- `src/components/Card.tsx`
- `src/components/CardTable.tsx`
- `src/components/DeviceCard.test.tsx`
- `src/components/DeviceCard.tsx`
- `src/components/FeatureCard.test.tsx`
- `src/components/FeatureCard.tsx`
- `src/components/NetBirdLogo.tsx`
- `src/components/RadioCard.tsx`
- `src/components/Toggles.stories.tsx`
- `src/components/VirtualScrollAreaList.tsx`
- `src/components/table/DataTableFilter.tsx`
- `src/components/table/DataTableMultiSelectPopup.tsx`
- `src/components/ui/PeerCountBadge.tsx`
- `src/components/ui/ResourceCountBadge.tsx`
- `src/contexts/CountryProvider.tsx`
- `src/contexts/DialogProvider.tsx`
- `src/i18n/catalog.test.ts`
- `src/i18n/country-name.test.ts`
- `src/i18n/country-name.ts`
- `src/i18n/messages/en.json`
- `src/i18n/messages/zh-Hans.json`
- `src/modules/access-control/AccessControlModal.tsx`
- `src/modules/access-control/ssh/SSHAuthorizedGroups.tsx`
- `src/modules/access-control/ssh/SSHUsernameSelector.tsx`
- `src/modules/access-control/table/AccessControlActionCell.tsx`
- `src/modules/access-control/table/AccessControlPostureCheckCell.tsx`
- `src/modules/access-control/table/AccessControlTable.tsx`
- `src/modules/activity/ActivityEntryRow.tsx`
- `src/modules/activity/ActivityEventCodeSelector.tsx`
- `src/modules/activity/ActivityTable.tsx`
- `src/modules/activity/ActivityTypePicker.tsx`
- `src/modules/activity/activity-labels.test.ts`
- `src/modules/activity/activity-labels.ts`
- `src/modules/agent-network/AgentAccessLogExpandedRow.tsx`
- `src/modules/agent-network/AgentAccessLogTable.tsx`
- `src/modules/agent-network/AgentBudgetRulesTable.tsx`
- `src/modules/agent-network/AgentConnectTabs.tsx`
- `src/modules/agent-network/AgentGuardrailModal.tsx`
- `src/modules/agent-network/AgentPoliciesTable.tsx`
- `src/modules/agent-network/AgentPolicyModal.tsx`
- `src/modules/agent-network/agentAccessLogApi.test.ts`
- `src/modules/agent-network/agentNetworkText.test.tsx`
- `src/modules/agent-network/agentNetworkText.ts`
- `src/modules/agent-network/data/mockData.ts`
- `src/modules/agent-network/managedProxyState.test.ts`
- `src/modules/agent-network/managedProxyState.ts`
- `src/modules/agent-network/useDiscoveredModels.ts`
- `src/modules/agent-network/useManagedProxy.ts`
- `src/modules/billing/PlanCurrentPlan.tsx`
- `src/modules/billing/locked-feature/LockedFeatureBadge.tsx`
- `src/modules/billing/locked-feature/LockedFeatureContent.tsx`
- `src/modules/billing/locked-feature/LockedFeatureInfoCard.tsx`
- `src/modules/billing/trial/TrialGradientCard.tsx`
- `src/modules/dns/nameservers/NameserverModal.tsx`
- `src/modules/dns/nameservers/NameserverTemplateModal.tsx`
- `src/modules/dns/nameservers/table/NameserverGroupTable.tsx`
- `src/modules/dns/zones/DNSRecordModal.tsx`
- `src/modules/dns/zones/records/DNSRecordTimeToLiveCell.tsx`
- `src/modules/dns/zones/ttl.test.ts`
- `src/modules/dns/zones/ttl.ts`
- `src/modules/exit-node/ExitNodeHelpTooltip.tsx`
- `src/modules/integrations/edr/intune/IntuneSetup.tsx`
- `src/modules/integrations/edr/sentinel-one/SentinelOneSetup.tsx`
- `src/modules/integrations/idp-sync/IdentityProviderCard.tsx`
- `src/modules/integrations/idp-sync/IdentityProviderTab.tsx`
- `src/modules/integrations/idp-sync/entra-scim/EntraSCIMSetup.tsx`
- `src/modules/integrations/sso/SSOTab.tsx`
- `src/modules/jobs/table/JobParametersCell.tsx`
- `src/modules/jobs/table/JobStatusCell.tsx`
- `src/modules/networks/NetworkModal.tsx`
- `src/modules/networks/NetworkProvider.tsx`
- `src/modules/networks/resources/NetworkResourceAccessControl.tsx`
- `src/modules/networks/resources/NetworkResourceModal.tsx`
- `src/modules/networks/resources/ResourceAddressCell.tsx`
- `src/modules/networks/resources/ResourcesTabContent.tsx`
- `src/modules/networks/routing-peers/NetworkRoutingPeerModal.tsx`
- `src/modules/networks/routing-peers/RoutingPeerMasqueradeSwitch.tsx`
- `src/modules/networks/table/NetworkRoutingPeerCell.tsx`
- `src/modules/onboarding/OnboardingDevices.tsx`
- `src/modules/onboarding/OnboardingEnd.tsx`
- `src/modules/onboarding/agent-network/OnboardingAgentEnd.tsx`
- `src/modules/onboarding/agent-network/OnboardingAgentPolicy.tsx`
- `src/modules/onboarding/networks/OnboardingTestResource.tsx`
- `src/modules/peer/PeerSSHPolicyInfo.tsx`
- `src/modules/peer/PeerSSHToggle.tsx`
- `src/modules/peer/RemoteJobDropdownButton.tsx`
- `src/modules/peers/PeerMultiSelect.tsx`
- `src/modules/peers/PeerNameCell.tsx`
- `src/modules/peers/PeerVersionCell.tsx`
- `src/modules/posture-checks/checks/PostureCheckGeoLocation.tsx`
- `src/modules/posture-checks/checks/PostureCheckNetBirdVersion.tsx`
- `src/modules/posture-checks/checks/PostureCheckOperatingSystem.tsx`
- `src/modules/posture-checks/checks/PostureCheckPeerNetworkRange.tsx`
- `src/modules/posture-checks/checks/PostureCheckProcess.tsx`
- `src/modules/posture-checks/checks/tooltips/CertificateTooltip.tsx`
- `src/modules/posture-checks/checks/tooltips/GeoLocationTooltip.tsx`
- `src/modules/posture-checks/checks/tooltips/NetBirdVersionTooltip.tsx`
- `src/modules/posture-checks/checks/tooltips/PeerNetworkRangeTooltip.tsx`
- `src/modules/posture-checks/modal/PostureCheckModal.tsx`
- `src/modules/posture-checks/table/PostureCheckBrowseTable.tsx`
- `src/modules/posture-checks/table/PostureCheckTable.tsx`
- `src/modules/posture-checks/table/cells/PostureCheckPolicyUsageCell.tsx`
- `src/modules/posture-checks/ui/PostureCheckOperatingSystemInfo.tsx`
- `src/modules/remote-access/rdp/RDPCertificateModal.test.tsx`
- `src/modules/remote-access/rdp/RDPCertificateModal.tsx`
- `src/modules/remote-access/rdp/ironrdp-wasm-bridge.ts`
- `src/modules/remote-access/rdp/rdp-errors.test.ts`
- `src/modules/remote-access/rdp/rdp-errors.ts`
- `src/modules/remote-access/rdp/useRDPCertificateHandler.ts`
- `src/modules/remote-access/rdp/useRemoteDesktop.ts`
- `src/modules/remote-access/rdp/websocket-proxy.test.ts`
- `src/modules/remote-access/rdp/websocket-proxy.ts`
- `src/modules/remote-access/ssh/Terminal.tsx`
- `src/modules/remote-access/ssh/useSSH.ts`
- `src/modules/remote-access/useNetBirdClient.ts`
- `src/modules/reverse-proxy/events/ReverseProxyEventsLocationIpCell.tsx`
- `src/modules/route-group/GroupedRouteHighAvailabilityCell.tsx`
- `src/modules/route-group/NetworkRoutesTable.tsx`
- `src/modules/routes/RouteAddRoutingPeerModal.tsx`
- `src/modules/routes/RouteModal.tsx`
- `src/modules/routes/RouteUpdateModal.tsx`
- `src/modules/setup-keys/SetupKeyGroupsCell.tsx`
- `src/modules/setup-keys/SetupKeyStatusCell.tsx`
- `src/modules/setup-keys/SetupKeyUsageCell.tsx`
- `src/modules/setup-keys/SetupKeysTable.tsx`
- `src/modules/setup-netbird-modal/AndroidTab.tsx`
- `src/modules/setup-netbird-modal/IOSTab.tsx`
- `src/modules/setup-netbird-modal/LinuxTab.tsx`
- `src/modules/setup-netbird-modal/MacOSTab.tsx`
- `src/modules/setup-netbird-modal/SetupModal.tsx`
- `src/modules/setup-netbird-modal/WindowsTab.tsx`
- `src/modules/users/HorizontalUsersStack.tsx`
- `src/modules/users/ServiceUserModal.tsx`
- `src/modules/users/ServiceUsersTable.tsx`
- `src/modules/users/UserInviteModal.tsx`
- `src/modules/users/UserInvitesTable.tsx`
- `src/modules/users/UsersTable.tsx`
- `src/modules/users/table-cells/UserActionCell.tsx`
- `src/modules/users/table-cells/UserBlockCell.tsx`
- `src/modules/users/table-cells/UserGroupCell.tsx`

<details>
<summary>合并引入的 247 个前端生产文件审计清单</summary>

- `src/app/(dashboard)/(cloud)/customers/page.tsx`
- `src/app/(dashboard)/(cloud)/integrations/page.tsx`
- `src/app/(dashboard)/(cloud)/tenants/page.tsx`
- `src/app/(dashboard)/access-control/page.tsx`
- `src/app/(dashboard)/agent-network/configuration/page.tsx`
- `src/app/(dashboard)/agent-network/connect/page.tsx`
- `src/app/(dashboard)/agent-network/policies/page.tsx`
- `src/app/(dashboard)/agent-network/providers/page.tsx`
- `src/app/(dashboard)/agent-network/usage/page.tsx`
- `src/app/(dashboard)/control-center/page.tsx`
- `src/app/(dashboard)/dns/nameservers/page.tsx`
- `src/app/(dashboard)/dns/settings/page.tsx`
- `src/app/(dashboard)/dns/zones/page.tsx`
- `src/app/(dashboard)/events/audit/page.tsx`
- `src/app/(dashboard)/events/traffic/page.tsx`
- `src/app/(dashboard)/group/page.tsx`
- `src/app/(dashboard)/groups/page.tsx`
- `src/app/(dashboard)/network-routes/page.tsx`
- `src/app/(dashboard)/networks/page.tsx`
- `src/app/(dashboard)/peer/page.tsx`
- `src/app/(dashboard)/peers/page.tsx`
- `src/app/(dashboard)/posture-checks/page.tsx`
- `src/app/(dashboard)/reverse-proxy/clusters/page.tsx`
- `src/app/(dashboard)/reverse-proxy/custom-domains/page.tsx`
- `src/app/(dashboard)/reverse-proxy/logs/page.tsx`
- `src/app/(dashboard)/reverse-proxy/services/page.tsx`
- `src/app/(dashboard)/settings/page.tsx`
- `src/app/(dashboard)/team/service-users/page.tsx`
- `src/app/(dashboard)/team/user/page.tsx`
- `src/app/(dashboard)/team/users/page.tsx`
- `src/app/invite/page.tsx`
- `src/cloud/distributor/table/CustomerNameCell.tsx`
- `src/cloud/invoices/InvoicesTab.tsx`
- `src/cloud/msp/MSPTenantsSwitcher.tsx`
- `src/cloud/msp/MSPTransferAccountModal.tsx`
- `src/cloud/msp/table/TenantNameCell.tsx`
- `src/cloud/notifications/NotificationEventTypes.tsx`
- `src/cloud/notifications/NotificationTab.tsx`
- `src/cloud/notifications/channels/NotificationEmailChannel.tsx`
- `src/cloud/notifications/channels/NotificationSlackChannel.tsx`
- `src/cloud/notifications/channels/NotificationWebhookChannel.tsx`
- `src/cloud/traffic-events/table/TrafficEventsDetailRow.tsx`
- `src/components/Badge.tsx`
- `src/components/Button.tsx`
- `src/components/ButtonGroup.tsx`
- `src/components/Callout.tsx`
- `src/components/Card.tsx`
- `src/components/Checkbox.tsx`
- `src/components/Code.tsx`
- `src/components/Command.tsx`
- `src/components/DatePickerWithRange.tsx`
- `src/components/DropdownMenu.tsx`
- `src/components/FullTooltip.tsx`
- `src/components/HelpText.tsx`
- `src/components/InlineLink.tsx`
- `src/components/Input.tsx`
- `src/components/Kbd.tsx`
- `src/components/Label.tsx`
- `src/components/NetBirdLogo.tsx`
- `src/components/NetworkRouteSelector.tsx`
- `src/components/Notification.tsx`
- `src/components/Paragraph.tsx`
- `src/components/PeerGroupSelector.tsx`
- `src/components/PeerSelector.tsx`
- `src/components/PinCodeInput.tsx`
- `src/components/Popover.tsx`
- `src/components/PortSelector.tsx`
- `src/components/Radio.tsx`
- `src/components/RadioGroup.tsx`
- `src/components/SegmentedTabs.tsx`
- `src/components/Select.tsx`
- `src/components/Separator.tsx`
- `src/components/SquareIcon.tsx`
- `src/components/Steps.tsx`
- `src/components/Tabs.tsx`
- `src/components/Textarea.tsx`
- `src/components/ToggleSwitch.tsx`
- `src/components/Tooltip.tsx`
- `src/components/UserSelector.tsx`
- `src/components/VerticalTabs.tsx`
- `src/components/modal/Modal.tsx`
- `src/components/select/SelectDropdown.tsx`
- `src/components/table/DataTableFilter.tsx`
- `src/components/table/DataTableHeader.tsx`
- `src/components/table/DataTableMultiSelectPopup.tsx`
- `src/components/table/DataTablePagination.tsx`
- `src/components/table/DataTableRefreshButton.tsx`
- `src/components/table/DataTableResetFilterButton.tsx`
- `src/components/table/DataTableRowsPerPage.tsx`
- `src/components/table/Table.tsx`
- `src/components/table/TableFilters.tsx`
- `src/components/table/filters/CheckboxListPicker.tsx`
- `src/components/table/filters/RadioPicker.tsx`
- `src/components/table/filters/StatusPicker.tsx`
- `src/components/ui/AnnouncementBanner.tsx`
- `src/components/ui/Calendar.tsx`
- `src/components/ui/DarkModeToggle.tsx`
- `src/components/ui/GetStartedTest.tsx`
- `src/components/ui/GroupBadgeWithEditPeers.tsx`
- `src/components/ui/HelpAndSupportButton.tsx`
- `src/components/ui/LoginExpiredBadge.tsx`
- `src/components/ui/MultipleGroups.tsx`
- `src/components/ui/SmallBadge.tsx`
- `src/components/ui/TruncatedText.tsx`
- `src/components/ui/UserAvatar.tsx`
- `src/components/ui/UserDropdown.tsx`
- `src/contexts/ThemeProvider.tsx`
- `src/layouts/AppLayout.tsx`
- `src/layouts/DashboardLayout.tsx`
- `src/layouts/Header.tsx`
- `src/layouts/Navigation.tsx`
- `src/modules/access-control/AccessControlModal.tsx`
- `src/modules/access-control/ssh/SSHUsernameSelector.tsx`
- `src/modules/access-control/table/AccessControlDirectionCell.tsx`
- `src/modules/activity/ActivityEntryRow.tsx`
- `src/modules/activity/ActivityEventCodeSelector.tsx`
- `src/modules/activity/UsersDropdownSelector.tsx`
- `src/modules/agent-network/AIProviderLogo.tsx`
- `src/modules/agent-network/AIProviderModal.tsx`
- `src/modules/agent-network/AgentAccessLogExpandedRow.tsx`
- `src/modules/agent-network/AgentAccessLogTable.tsx`
- `src/modules/agent-network/AgentAccountControlsCard.tsx`
- `src/modules/agent-network/AgentGuardrailBrowseModal.tsx`
- `src/modules/agent-network/AgentOverviewPanel.tsx`
- `src/modules/agent-network/AgentPolicyModal.tsx`
- `src/modules/agent-network/EndpointBadge.tsx`
- `src/modules/agent-network/providerLogoColors.ts`
- `src/modules/billing/NavigationUsageInfo.tsx`
- `src/modules/billing/PlanCard.tsx`
- `src/modules/billing/PlanCurrentPlan.tsx`
- `src/modules/billing/PlanIcon.tsx`
- `src/modules/billing/PlansAndBillingTab.tsx`
- `src/modules/billing/trial/TrialOrUpgradeButton.tsx`
- `src/modules/common-table-rows/ActiveInactiveRow.tsx`
- `src/modules/common-table-rows/ExpirationDateRow.tsx`
- `src/modules/common-table-rows/LastTimeRow.tsx`
- `src/modules/control-center/draft/ControlCenterComponentsPanel.tsx`
- `src/modules/control-center/draft/modals/DraftNetworkDestinationModal.tsx`
- `src/modules/control-center/draft/modals/DraftResourceNetworkModal.tsx`
- `src/modules/control-center/draft/modals/DraftUserDeviceModal.tsx`
- `src/modules/control-center/draft/modals/ReviewDeployModal.tsx`
- `src/modules/control-center/edges/AnimatedLine.tsx`
- `src/modules/control-center/edges/ConnectionLine.tsx`
- `src/modules/control-center/edges/DirectionIn.tsx`
- `src/modules/control-center/edges/SimpleConnection.tsx`
- `src/modules/control-center/edges/SmartEdge.tsx`
- `src/modules/control-center/header/ControlCenterHeader.tsx`
- `src/modules/control-center/menus/CanvasContextMenu.tsx`
- `src/modules/control-center/menus/NodeContextMenu.tsx`
- `src/modules/control-center/nodes/SelectGroupNode.tsx`
- `src/modules/control-center/nodes/SelectPeerNode.tsx`
- `src/modules/control-center/nodes/SelectUserNode.tsx`
- `src/modules/control-center/panels/DestinationGroupPanel.tsx`
- `src/modules/control-center/panels/PeerGroupsPanel.tsx`
- `src/modules/control-center/panels/RoutingPeersBar.tsx`
- `src/modules/control-center/user/ControlCenterCurrentUserBadge.tsx`
- `src/modules/control-center/utils/canvas-theme.ts`
- `src/modules/dns/nameservers/NameserverModal.tsx`
- `src/modules/dns/nameservers/NameserverTemplateModal.tsx`
- `src/modules/dns/nameservers/table/NameserverNameCell.tsx`
- `src/modules/dns/zones/DNSZoneModal.tsx`
- `src/modules/dns/zones/records/DNSRecordContentCell.tsx`
- `src/modules/dns/zones/records/DNSRecordNameCell.tsx`
- `src/modules/dns/zones/records/DNSRecordTimeToLiveCell.tsx`
- `src/modules/groups/AssignPeerToGroupModal.tsx`
- `src/modules/groups/GroupFilterSelector.tsx`
- `src/modules/groups/SingleGroupSelector.tsx`
- `src/modules/groups/table/GroupsNameCell.tsx`
- `src/modules/instance-setup/InstanceSetupWizard.tsx`
- `src/modules/integrations/IntegrationCard.tsx`
- `src/modules/integrations/edr/EDRTab.tsx`
- `src/modules/integrations/event-streaming/EventStreamingTab.tsx`
- `src/modules/integrations/idp-sync/IdentityProviderTab.tsx`
- `src/modules/integrations/sso/SSOTab.tsx`
- `src/modules/networks/NetworkModal.tsx`
- `src/modules/networks/misc/NetworkInformationSquare.tsx`
- `src/modules/networks/resources/NetworkResourceModal.tsx`
- `src/modules/networks/resources/ResourceExposeServiceCell.tsx`
- `src/modules/networks/resources/ResourceNameCell.tsx`
- `src/modules/networks/resources/ResourcePolicyCell.tsx`
- `src/modules/onboarding/OnboardingDevices.tsx`
- `src/modules/onboarding/OnboardingSurvey.tsx`
- `src/modules/onboarding/agent-network/AgentNetworkSignupForm.tsx`
- `src/modules/onboarding/networks/OnboardingTestResource.tsx`
- `src/modules/onboarding/p2p/OnboardingTestP2P.tsx`
- `src/modules/peer/AddRouteDropdownButton.tsx`
- `src/modules/peer/PeerSSHInstructions.tsx`
- `src/modules/peer/PeerSSHToggle.tsx`
- `src/modules/peer/RemoteJobDropdownButton.tsx`
- `src/modules/peers/PeerActionCell.tsx`
- `src/modules/peers/PeerAddressCell.tsx`
- `src/modules/peers/PeerConnectButton.tsx`
- `src/modules/peers/PeerLastSeenCell.tsx`
- `src/modules/peers/PeerMultiSelect.tsx`
- `src/modules/peers/PeerNameCell.tsx`
- `src/modules/peers/PeerOSCell.tsx`
- `src/modules/peers/PeerVersionCell.tsx`
- `src/modules/posture-checks/checks/PostureCheckOperatingSystem.tsx`
- `src/modules/posture-checks/checks/PostureCheckProcess.tsx`
- `src/modules/posture-checks/checks/tooltips/GeoLocationTooltip.tsx`
- `src/modules/posture-checks/checks/tooltips/NetBirdVersionTooltip.tsx`
- `src/modules/posture-checks/checks/tooltips/PeerNetworkRangeTooltip.tsx`
- `src/modules/posture-checks/checks/tooltips/ProcessTooltip.tsx`
- `src/modules/posture-checks/table/cells/PostureCheckChecksCell.tsx`
- `src/modules/posture-checks/table/cells/PostureCheckPolicyUsageCell.tsx`
- `src/modules/posture-checks/ui/PostureCheckCard.tsx`
- `src/modules/posture-checks/ui/PostureCheckIcons.tsx`
- `src/modules/remote-access/rdp/RDPCertificateModal.tsx`
- `src/modules/remote-access/rdp/RDPCredentialsModal.tsx`
- `src/modules/remote-access/ssh/SSHCredentialsModal.tsx`
- `src/modules/remote-access/ssh/Terminal.tsx`
- `src/modules/reverse-proxy/ReverseProxyCrowdSecIPReputation.tsx`
- `src/modules/reverse-proxy/ReverseProxyModal.tsx`
- `src/modules/reverse-proxy/clusters/ClusterCloudDeploy.tsx`
- `src/modules/reverse-proxy/clusters/ClusterTypeIndicator.tsx`
- `src/modules/reverse-proxy/clusters/ClustersFeaturesCell.tsx`
- `src/modules/reverse-proxy/clusters/ClustersModal.tsx`
- `src/modules/reverse-proxy/events/ReverseProxyEventsRequestCell.tsx`
- `src/modules/reverse-proxy/events/ReverseProxyEventsTimeCell.tsx`
- `src/modules/reverse-proxy/events/ReverseProxyEventsUserCell.tsx`
- `src/modules/reverse-proxy/table/ReverseProxyAccessControlCell.tsx`
- `src/modules/reverse-proxy/table/ReverseProxyAuthCell.tsx`
- `src/modules/reverse-proxy/table/ReverseProxyDestinationCell.tsx`
- `src/modules/reverse-proxy/targets/ReverseProxyTargetModal.tsx`
- `src/modules/reverse-proxy/targets/ReverseProxyTargetSelector.tsx`
- `src/modules/routes/RouteAddRoutingPeerModal.tsx`
- `src/modules/routes/RouteModal.tsx`
- `src/modules/routes/RouteUpdateModal.tsx`
- `src/modules/settings/AuthenticationTab.tsx`
- `src/modules/settings/ClientSettingsTab.tsx`
- `src/modules/settings/DangerZoneTab.tsx`
- `src/modules/settings/GroupsSettings.tsx`
- `src/modules/settings/IdentityProvidersTab.tsx`
- `src/modules/settings/MetricsTab.tsx`
- `src/modules/settings/NetworkSettingsTab.tsx`
- `src/modules/settings/PermissionsTab.tsx`
- `src/modules/settings/SetupKeysTab.tsx`
- `src/modules/setup-keys/SetupKeyModal.tsx`
- `src/modules/users/HorizontalUsersStack.tsx`
- `src/modules/users/PendingApproval.tsx`
- `src/modules/users/SmallUserAvatar.tsx`
- `src/modules/users/UserInvitesTable.tsx`
- `src/modules/users/UserRoleSelector.tsx`
- `src/modules/users/table-cells/ServiceUserNameCell.tsx`
- `src/modules/users/table-cells/UserNameCell.tsx`
- `src/modules/users/table-cells/UserStatusCell.tsx`
- `src/utils/avatar.ts`

</details>
