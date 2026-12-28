---
title: 'Privacy Policy'
description: 'How we collect, use, store, share and protect your personal information.'
order: 1
version: '1.2'
updated: '2026-12-27'
effectiveDate: '2026-12-27'
---

WFNexus ("we", "us" or "the Service") is a reference and companion tool for Warframe players. We understand the importance of your personal information and protect it in accordance with applicable data protection laws.

This policy applies to the WFNexus website (wfnexus.net), mobile app (Android, iOS, etc.) and related online features; if we later launch a mini program, desktop client or other client, this policy will also apply. It does not apply to third-party services linked from or integrated into the Service (such as Warframe Market, QQ, Discord, app stores or official game websites), which have their own privacy rules.

**Important:** The Chinese version of this policy prevails; other language versions are provided for reference only. Please read and understand this policy before registering or using features that require an account.

## 1. Information We Collect

We collect information only to the extent necessary to provide specific features. You may choose not to provide certain information, but you may then be unable to use features that depend on it.

### 1.1 Account and Authentication Information

| Category | Details | Purpose |
| --- | --- | --- |
| Registration and sign-in | Email address, password (stored only as an irreversible hash), email verification status, nickname, account role | Create and verify accounts, sign in, display nickname, access control |
| Two-factor authentication | 2FA status, two-factor authentication secret and recovery codes, failed attempt count and lockout time | Enable 2FA, verify one-time codes, prevent brute-force attempts |
| Account profile | User ID, account creation and update time | Associate your data and provide account management |

### 1.2 Security and Device Information

- Sign-in and session information: IP address, browser or client identifier, session creation and last-active time, successful and failed sign-in records, used for account security auditing and troubleshooting.
- Device identification and management: to recognize the same device, merge duplicate sessions and enforce the concurrent device limit (5 devices by default), the Web uses a random device identifier cookie, and the mobile app uses its sign-in session and device information. When the limit is exceeded, the least recently used device session is removed.
- You can review your active devices and recent sign-in records under Security in the Personal Center, and sign out of devices there.

### 1.3 Content You Provide or Generate

| Feature | Information involved |
| --- | --- |
| Personal data spaces | Your selected game realm (Global / CN) and the corresponding data space identifier |
| Todos and planning | Custom todos, task completion state, crafting goals, material farming plans, collected material quantities |
| Library progress | Personal progress and collection markers for codex, enemies, items and library entries |
| Builds, guides and short reviews | Build loadouts, guide text, short reviews, reports, and their authors, timestamps and status |
| Collaborative wiki | Revision body, edit summary, author nickname, revision history and review status |
| Messages and feedback | Site messages (including messages sent by administrators) and read state; feedback ticket category, title, body, admin replies and status |
| Experience and check-in | Daily check-in records, XP ledger, total XP |
| Trade market | In-game name, realm, presence status, buy / sell orders, transaction records, counterparty in-game name, Credit records |

Published builds, guides, short reviews, wiki revisions and trade orders are shown to other users or visitors according to each feature's visibility settings; drafts, hidden content, site messages and feedback tickets are not disclosed to other ordinary users. Collaborative wiki pages retain revision history, edit summaries and author nicknames. Guest todos, crafting plans and material plans saved locally while signed out remain on your device and are merged into the matching personal data space after sign-in.

### 1.4 Usage Analytics, Error Diagnostics and Operational Logs

To keep the Service stable and understand feature usage, we process:

- Usage analytics: anonymous visitor identifiers (cookies on the Web; an anonymous daily identifier derived from the access IP or another anonymous identifier on the mobile app), client type, access time, path and sign-in status, used to calculate online users in the last 5 minutes, daily unique visitors, page views and per-platform trends;
- Error and crash diagnostics: when a page, client or the server encounters an exception, we use the third-party error monitoring service Sentry (provided by Functional Software, Inc.; see its [Privacy Policy](https://sentry.io/privacy/)) to record the error type and stack trace, the page or API path where it occurred (without query parameters), client type and app version, device and system information, IP address and the time of occurrence, to locate and fix faults. Main uses and activation on each client:

  | Client | Main purpose | Activation |
  | --- | --- | --- |
  | Web (wfnexus.net) | Records web script errors, resource and API exceptions to diagnose browser compatibility and page faults | Active when the page loads |
  | Android / iOS mobile app | Records app crashes, native exceptions and embedded page errors to diagnose device and OS compatibility and stability issues | Error telemetry is off by default; Sentry is initialized only after you agree to this policy and turn on the “Error telemetry” switch, and reporting stops when you turn it off |
  | Server (API) | Records API exceptions and server errors for operational troubleshooting | Effective only when enabled at deployment |

  Sentry processes the above diagnostic information only as an entrusted processor following our instructions, and we do not intentionally associate this information with your account identity;
- Server operational, security and audit logs: for security auditing, troubleshooting and legal compliance, the server records authentication and key operation events such as sign-in, registration, sign-out, two-factor verification, password changes, account deletion and data exports (including IP address, client identifier, time, path and necessary account identifiers), as well as basic information about mutating and failed requests (request method, path, status code, duration, IP address and user ID). Logs do not record passwords, tokens, verification codes or request bodies, and are retained for 180 days (at least 6 months) by default. Account deletion audit records are retained for at least 6 months.

This data is used only for aggregate analysis, security auditing and troubleshooting, and is not used for advertising, profiling or cross-site tracking. When you are not signed in, we do not associate anonymous identifiers with your real identity.

### 1.5 Email Communications

When you register, verify your email, reset your password, change your password, request or cancel account deletion, complete account deletion or receive security notices, we send emails to the address you provided through our email delivery service. We do not use your email address for marketing. The recipient address for deletion notification emails is kept only as long as needed for delivery and deleted promptly after sending, for no more than 7 days.

### 1.6 Public Third-Party Data

World state, fissures, relics, codex content and market data shown in the Service come from official public game data, public community data sources and other public channels, as well as (only when the Global market is enabled) public Warframe Market APIs. These requests are made by our server, and we do not provide your account, email or other personal information to those data sources.

## 2. How We Use Information

We process the information above to:

1. Provide registration, sign-in, email verification, two-factor authentication, device management and data synchronization (including merging guest local data into the matching personal data space after sign-in);
2. Provide world state, fissures and relics, codex, library, planning, builds and guides, short reviews, collaborative wiki, market and other core features;
3. Protect account and service security and detect abnormal sign-ins, abuse, inflated activity and prohibited content;
4. Handle user reports, moderate community content and wiki revisions, and respond to feedback tickets;
5. Produce aggregate usage statistics and operational analysis to improve the product and performance;
6. Send notices directly related to your account or the Service (such as security alerts and service change announcements);
7. Comply with legal obligations and respond to disputes, investigations and judicial or administrative requests.

We do not sell or rent your personal information to third parties, and we do not use it for personalized advertising. If we need to use information for a purpose not described in this policy, we will obtain your consent as required by law.

## 3. Cookies and Local Storage

### 3.1 Cookies

The following cookies are used on the Web; native mobile sessions use a sign-in token and do not rely on these cookies for sign-in.

| Name | Type | Lifetime | Purpose |
| --- | --- | --- | --- |
| Sign-in session cookie | Strictly necessary | Up to about 7 days | Maintain sign-in state and identify the current session |
| Device identifier cookie | Strictly necessary | Up to 365 days | Recognize the same device, merge duplicate sessions and enforce the concurrent device limit |
| Visitor identifier cookie | Analytics | Up to 365 days | Anonymous visitor identifier for aggregate usage statistics |

All cookies above are set by the server, readable only by the server, restricted from being sent cross-site, and transmitted securely over HTTPS. We do not set third-party advertising or tracking cookies.

### 3.2 Browser and App Local Storage

To remember interface preferences and keep guest data locally, we store the following in browser local storage and the mobile app's embedded page local storage:

- Interface language and selected game realm;
- Display mode of the planning page;
- Custom panels and display preferences for the world state page;
- Guest todos, crafting plans and material plans saved locally while signed out (stored separately for Global and CN);
- Consent status and accepted version for the Terms of Use and Privacy Policy, and the error telemetry preference.

Local data for Global and CN is stored separately and, after sign-in, merged into the matching data space; legacy data that did not distinguish realms is migrated to the active data space the first time it is read. Guest local data is not uploaded before sign-in; once cleared, unsynced data cannot be recovered.

You can clear local storage in your browser or mobile app settings; clearing app data or uninstalling the mobile app deletes all local data in the app. Disabling strictly necessary cookies will prevent sign-in and personal features from working on the Web.

### 3.3 Mobile App Specifics

- The native mobile app (Android / iOS) stores the sign-in token in platform secure storage to keep you signed in; the embedded web preview environment uses session-level storage rather than plaintext persistent storage.
- The mobile app uses embedded page local storage for the interface preferences and guest local data listed in 3.2; clearing app data or uninstalling the app deletes this data as well.
- Error telemetry on mobile is off by default: the error monitoring service is initialized and starts reporting only after you actively turn on the “Error telemetry” switch in the first-launch notice; you can also turn it off at any time in Settings.
- The current version uses network access (including network state) permission only, to load game data and support the error diagnostics service, and has not enabled message push or local notification subscriptions; if we launch push, local notifications, photo library, camera, file storage or other features requiring system permissions in the future, we will update this policy and request your authorization before use.
- If you download or update the app through an app store, the app store operator may process download, installation, update and store-provided diagnostics under its own rules.
- When the network is unavailable, the mobile app may be unable to load the latest game data or submit actions; a stored sign-in state is revalidated with the server when connectivity returns.

## 4. Sharing, Entrusted Processing and Disclosure

We do not sell your personal information. We share or disclose necessary information only in the following cases:

- **Infrastructure and technical service providers**: to provide servers, databases, caching, email delivery, error monitoring (if enabled), app store distribution and other services, we may entrust providers with data necessary to operate the Service and require them to maintain confidentiality and security;
- **Content you make public**: published builds, guides, short reviews, wiki revisions and trade orders are shown to other signed-in users or visitors according to feature settings; wiki revisions may include the author nickname and edit summary. After account deletion completes, content you published publicly is retained and displayed anonymously as "已注销用户";
- **Administrator moderation**: authorized administrators may access relevant content and account information to the extent necessary to handle reports, reply to feedback tickets, send site messages, review wiki revisions and maintain service security. After account deletion completes, submitter and reporter identities in feedback tickets and moderation reports are anonymized as "已注销用户（ID）" and the records are retained as needed for operations and compliance;
- **Public-content submission moderation data**: when you publish or edit a public build, guide, short review, comment or wiki revision, or submit a report, we record the IP address, User-Agent and client platform used at submission. This information is used only for content moderation, security auditing and handling violations; it is visible only to administrators, is not disclosed to the public or other users, and is retained with audit logs for 180 days by default;
- **Legal requirements and protection of rights**: when required by laws and regulations, by judicial or administrative authorities, or necessary to protect the rights and interests of users, the public or us;
- **With your consent**: in other cases, we will obtain your explicit consent in advance.

## 5. Storage and Protection

- **Location**: your information is stored on servers used by us or our service providers and may be located outside your country or region. Where cross-border transfer occurs, we will fulfill applicable legal requirements.
- **Retention**: account information is retained while your account is in use; analytics data is retained for 90 days by default; server operational, security and audit logs as well as account deletion operation records are retained for 180 days (at least 6 months) by default; verification codes, sessions and security lockout records are retained as long as necessary for their purposes; guest local data remains on your device until you clear it or it is merged after sign-in. After you request account deletion, the account enters a 7-day deletion countdown during which other features are disabled but you can sign in to cancel; when the countdown ends, your email, nickname, sign-in credentials, two-factor configuration, sessions and verification codes, both data spaces and common account personal data are deleted or anonymized. Published builds, guides, reviews, comments and wiki revisions are retained and displayed as "已注销用户"; identities in feedback tickets and moderation reports are anonymized as "已注销用户（ID）" and retained; data in database backups is removed as backups rotate and is not used for other purposes. Security and audit logs required by law are retained for the statutory period and used only for security and compliance purposes. Retention periods may be adjusted within the lawful scope according to operational needs and legal requirements.
- **Security**: we use HTTPS transport, password hashing, server-only session cookies on the Web, platform secure storage on mobile, access controls, device management, two-factor authentication and rate limiting to protect information. No internet environment is absolutely secure. If a personal information security incident occurs, we will take remedial measures and notify you as required by law.

## 6. Your Rights

To the extent permitted by applicable law, you have the right to:

- Access and copy your account information and personal data;
- Correct or complete inaccurate or incomplete information (you can edit most personal data in the Personal Center; nickname changes must follow the rules published on the page and are limited to once per UTC calendar month);
- Delete personal information or close your account. You can request account deletion on Web, mobile and other platforms via Personal Center → Account Security → Delete Account, entering your email or nickname and completing two-factor verification (if enabled) as instructed on the page. A 7-day deletion countdown starts after submission; during this period you can sign in and cancel on the "Account deletion in progress" page, and after the countdown ends we will process it as described in Section 5. You may also contact us at the email below for assistance;
- Withdraw consent, restrict or object to processing (withdrawal does not affect processing carried out on the basis of consent before withdrawal);
- Clear local storage data in your browser or device (on the Web, clear site data in browser settings; on mobile, clear app data or uninstall the app);
- Request an explanation of our personal information processing rules.

You can view and edit most information yourself in the Personal Center, or send a request to [support@wfnexus.net](mailto:support@wfnexus.net). We will respond within a reasonable period after verifying your identity.

## 7. Minors

The Service is primarily intended for players with full civil capacity. If you are under 14 or below the age of consent in your region, you should use the Service with the consent and guidance of a parent or guardian and avoid providing unnecessary personal information. Guardians who discover that a minor has used the Service or provided information without consent may contact us at the email above, and we will delete the relevant information or account after verification.

## 8. Third-Party Services

The Service may contain links or entry points to third-party platforms, such as the QQ group, Discord server, Warframe Market or official game websites; distribution through app stores also involves app store operators. Third parties process your information independently, and we do not control their privacy practices. We recommend reading their privacy policies before use.

## 9. Changes to This Policy

We may update this policy in response to feature changes or legal requirements. The updated policy will be published on this page with its version, last updated date and effective date. For material changes, we will provide notice through site announcements, site messages, email or in-app notices. If you continue to use the Service after an update takes effect, you are deemed to have read and accepted the updated policy.

## 10. Contact Us

If you have any questions, comments, complaints or requests regarding this policy or our processing of personal information, please contact:

- Email: [support@wfnexus.net](mailto:support@wfnexus.net)

We will handle and respond as soon as possible after verifying your identity. If you are not satisfied with our response, or believe our processing infringes your lawful rights, you may also complain to the competent personal information protection authority.
