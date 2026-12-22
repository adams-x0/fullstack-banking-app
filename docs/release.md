# Arcstone Bank local release verification

**22 December 2026** | [Application baseline fd7ec60](https://github.com/adams-x0/fullstack-banking-app/commit/fd7ec609e072e27598aea7aa96017cdea8a785f5) | [Presentation](presentation.pdf) | [Demo instructions](demo.md)

The published application baseline contains BANK-70 and the reviewed BANK-54 through BANK-65 integrations. This delivery adds documentation and presentation materials only. No release-blocking product defect was reproduced.

## Review and method

- Fetch and prune found no additional developer changes. BANK-55 contains the BANK-54 follow-up. [PR 26](https://github.com/adams-x0/fullstack-banking-app/pull/26) preceded dependent [PR 27](https://github.com/adams-x0/fullstack-banking-app/pull/27). Both heads are ancestors of main and GitHub reports both PRs merged. The earlier [integration report](../frontend/docs/bank-58-integration-review.md) records Alexander's selective integration from alexnew and Kaveh's BANK-56 takeover.
- Reviewed the lazy route tree, navigation, role guards, HTTP interceptors, SessionService, Spring Security, controller paths, DTOs and service-level ownership checks. The shared transaction service permits administrators as well as authorized customers. Employees have no financial operations. No unsupported feature API, unfinished banking route, conflict marker or embedded operational credential was identified in the reviewed code.
- Rebuilt with installed dependencies and the existing lockfile. From frontend, `npm run build` passed and `npm test -- --watch=false` passed **792 tests in 61 files**. From backend, `mvn clean verify` passed **483 tests** with zero errors, failures or skips on JDK 21. Total automated tests = **1,275**.
- Ran Chrome with Playwright Core against Angular's actual dev proxy on localhost port 4200, Spring Boot on port 8080, and a newly initialized PostgreSQL 18 cluster on loopback. Used four freshly registered identities per run and assigned two local staff roles before login. No shared RDS mutation or AWS deployment. The browser harness is local and independent of the unit test count.
- Reproduce manually using the [demo sequence](demo.md#live-sequence). For negative checks use the cases below. Do fault injection only in an isolated test browser. The earlier BANK-58 production bundle run complements the development proxy run.

## Regression checklist

Final browser run **38b6baed**. The IDs below refer only to that run. Each row records the acceptance check and observation.

| Check | Expected | Actual | Result |
| --- | --- | --- | --- |
| Registration and login | Four valid sessions and role-specific landing pages | Four registrations returned 201 and four logins returned 200. Customer refresh restored identity and the empty account state | Pass |
| Session and CSRF | Login and writes protected with renewed token | Browser observed login token and changed authenticated token. Missing and invalid tokens returned 403. No automatic retry | Pass |
| Navigation | Guarded direct links, working actions and missing route | All eight customer actions opened by keyboard. Back and Forward worked. Unknown URL displayed Page not found. Staff directory, customer detail, application review and admin transaction landing pages opened | Pass |
| Applications | Individual and joint rows start pending | Four 201 responses. Three pending after the first three submissions. One remained after review | Pass |
| Invitations | Decisions refresh counts and ownership | B accepted 7 and declined 8. Pending invitations returned to zero. SQL showed two accepted owners on 7 and one declined owner on 8 | Pass |
| Employee | Search, review, approve and deny | Lookup and details worked. Accounts 5 and 7 approved, 6 denied. Customer tracker reflected decisions | Pass |
| Validation | Invalid values, insufficient funds, same ID and denied source blocked | Zero, negative, fractional cents and excessive withdrawals or transfers blocked. Denied account stayed unselected | Pass |
| Customer money | Confirmation submits once despite double click | Three POSTs. Deposit $10, withdraw $1.25, transfer $2.50. List and details showed $6.25 and $2.50. Dashboard showed $8.75 | Pass |
| Permissions | Unowned and wrong-role operations rejected | B could neither read nor withdraw from 5. Customer and employee denied admin account route and API. Administrator denied customer dashboard | Pass |
| Administrator | Lookup, list, details, money movement and valid cancellation | $0.50 deposit, transfer and withdrawal all returned 200, restoring the initial balances. Account 8 cancelled at zero | Pass |
| Load error | Show loading, error and recovery | Delayed injected 500 on account read showed spinner and unavailable summary. Retry restored $8.75 | Pass |
| Uncertain outcome | No duplicate write or false success | Browser corrupted only the real 200 body after a $0.01 transfer from 5 to 7. Review locked until read refresh showed $6.24 | Pass |
| External recipient | Explicit new confirmation after CSRF denial | B saw refusal after session verification. The form reset. A fresh $0.25 transfer from 7 to 5 succeeded without exposing 5 to B | Pass |
| Logout and history | Both tabs clear protected information | Logout returned 204. Both tabs reached login. Back did not restore customer data. Out-of-band server logout forced reauthentication | Pass |
| Identity change | Restored URL cannot select a previous user's account | Signing in as B returned to the saved transfer path with 5 rejected and no source selected. Second tab showed B's $2.26 without A's identity | Pass |
| Layout and accessibility | No horizontal overflow and usable controls | Dashboard fit 320, 768 and 1440 CSS pixels. Transfer fit 320 pixels with labeled inputs. Enter opened each quick action | Pass |

### Financial reconciliation

PostgreSQL ledger entries 9 through 16 recorded exactly eight successful operations. The corrupted response accounted for one real transfer. The CSRF refusal accounted for none. After the two additional transfers, account 5 held $6.49 and account 7 held $2.26. Their sum was $8.75. Accounts 6 and 8 retained zero balances with DENIED and CANCELLED statuses respectively.

## Findings and retest

The extended browser check initially expected a dashboard after signing in from browser history. The app correctly preserved a permitted return URL and rechecked the new user's source eligibility. The corrected local assertion verified both the restored path and the rejected account. The full rerun passed. No production change was necessary.

Angular development mode reported NG0956 while the one-item deposit validation message changed. Invalid amounts remained blocked. This is a nonblocking rendering observation for frontend follow-up. Other corrections in this release cover the obsolete backend clone URL, database setup guidance, an incorrect cookie spelling and outdated frontend scaffolding instructions.

## Limits and handoff

- **BANK-66** meets the reviewed local integration and security acceptance checks. The scope was functional verification. Penetration testing was outside this review.
- **BANK-67** has passing technical regression evidence. Team confirmation of readiness and agreement on limitations remain open. The requested isolated database replaced the shared RDS scenario in Jira. Shared RDS behavior is unverified.
- **BANK-68** has setup documentation, a deck, suggested speakers and a reproducible checklist. Keep open until the team rehearses, reviews actual Jira status and contributions, and confirms and submits the agreed training artifacts.
- The previously reviewed BANK-54, BANK-55, BANK-56, BANK-57, BANK-58, BANK-62, BANK-63, BANK-64 and BANK-65 remain candidates for Done. No Jira transitions were performed.
- Chrome viewport simulation and keyboard checks do not establish WCAG conformance or cross-browser compatibility. Server invalidation simulated session loss. Elapsed idle expiry, production load, external deployment and a live team rehearsal were not tested. No cloud resources are required.
