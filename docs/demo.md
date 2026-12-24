# Arcstone Bank presentation and live demonstration

**Prepared for rehearsal.** The speaking assignments below are proposals. A team rehearsal, approval and submission have not been recorded.

Open the downloaded [HTML deck](presentation.html) locally and use the arrow keys or Back and Next. The [PDF](presentation.pdf) works offline. Allow 12 minutes plus questions.

| Slide | Suggested speaker | Time | Cue |
| --- | --- | --- | --- |
| 1. Overview and objectives | Kaveh | 0:30 | Introduce a joint application and the three roles. |
| 2. Full-stack architecture | Adams | 1:00 | Follow one customer-list request from Angular through Nginx and Spring Boot to PostgreSQL. |
| 3. Database design | Alexander | 1:00 | Explain how two accepted owners can share one account balance. |
| 4. Authentication and security | Adams | 1:00 | Show the session check and token refresh by request name. Keep headers and payloads hidden. |
| 5. Customer | Binyam | 2:30 | Submit and respond to applications. Pause for slide 6, then demonstrate all three money actions. |
| 6. Employee | Adams | 1:30 | Search for the applicant and review the IDs before approval or denial. Give control back to Binyam. |
| 7. Administrator | Alexander | 1:30 | Show all accounts, cancel a pending zero-balance account and perform the three authorized writes. |
| 8. Testing | Kaveh | 1:00 | Contrast the normal demo balances with the separate fault-injection test below. |
| 9. Scrum and collaboration | All, led by Kaveh | 1:00 | Open Jira. Each speaker names one ticket, who they worked with, and how they verified the result. Use Git history as backup. |
| 10. Results and improvements | Kaveh | 1:00 | Summarize what passed, what is still open, and what the team would improve next. Take questions. |

## How to present the technology and the journey

Use the browser as the main demo. Start with a customer applying for an account, follow it into the employee queue, then return to the customer to show what changed. Use the slides for architecture, security, and the project story. Keep the focus on the workflow and its outcome. If a short code example adds context to a specific challenge, show only that excerpt. If a required feature has no usable browser screen, use a prepared Postman request with approved test data and keep credentials, cookies, and tokens hidden.

The [public HTTPS demo](https://18.191.18.36/login) can show sign-in and My Accounts with approved test accounts. Run the application and transaction sequence below on the disposable local database. Keep the local site ready as a fallback.

### Speaker cues and handoffs

- **Kaveh opens.** “Arcstone Bank lets customers apply for individual or joint accounts. We’ll follow an application from the customer’s request through an employee’s decision.” Hand off to Adams for architecture.
- **Adams explains architecture.** “When an employee opens Customers, Angular asks Spring Boot for the list. Spring Security checks the session and permissions. Spring Boot reads PostgreSQL and returns the data for Angular to display. On the hosted demo, Nginx serves Angular and forwards API requests.” Hand off to Alexander for joint ownership.
- **Alexander explains the data.** “Two owners can share one account and one balance. PostgreSQL stores the account and records which customers are associated with it.” Hand back to Adams for security.
- **Adams explains security.** “The browser uses a session cookie after sign-in. The server checks the user’s role and checks a CSRF token before protected changes. We fixed a two-tab bug where the previous username could appear alongside newly loaded account data.” Hand off to Binyam to apply and respond to the joint invitation.
- **Binyam demos the customer.** Submit the applications, show the invitee’s response, and give Adams the application IDs. After employee review, refresh the customer tracker and demonstrate the approved account transactions. Hand off to Alexander.
- **Adams demos employee review.** Open **View customers**, search by username, then open **Applications**. Match the IDs, approve the individual and accepted joint applications, deny the second individual application, and leave the last application for the administrator. Hand back to Binyam.
- **Alexander demos the administrator.** Show **All Accounts** and cancel the reserved pending account. Use the local test data for any financial writes. Hand back to Kaveh for evidence and lessons.

### Jira evidence for the team journey

Open Jira during the Scrum segment. Each speaker names one contribution, one dependency or handoff, and what verified the result. Keep this segment to one minute by preparing the tickets in advance.

- **BANK-58** records the integration work and shows how the team shared API contracts and test evidence.
- **BANK-70** gives Adams a concrete challenge to explain. Switching users across tabs exposed a stale session display. The fix checks the active session before showing protected account data.
- **BANK-71 and BANK-72** show how the team delivered and recovered releases. The Spring Boot image ran on EC2. Jenkins verified the build and backend rollback, then verified a separate rollback of the Nginx-hosted HTTPS frontend. When packaging ran out of disk space, expanding the Jenkins volume allowed the archive to complete.
- **Close with what remains.** The team verified S3 publishing separately. S3-hosted rollback, restricted Jenkins management access, and a least-privilege Jenkins instance role remain open. Explain which of these the team would address in a future iteration.

[Jira integration record](../frontend/docs/bank-58-integration-review.md) · [BANK-70](https://akhavankaveh.atlassian.net/browse/BANK-70) · [BANK-71](https://akhavankaveh.atlassian.net/browse/BANK-71) · [BANK-72](https://akhavankaveh.atlassian.net/browse/BANK-72) · [Progress tracker](progress.md)

## Setup checklist

- [ ] Follow the [root setup](../README.md#run-locally) with a fresh local database. Confirm the JDBC host, database and schema. Never use a shared database for this sequence.
- [ ] Verify the frontend at `http://localhost:4200` and HTTP 200 from `/api/auth/csrf` on that origin. Do not project tokens, session cookies or passwords.
- [ ] Use four separate browser profiles. Two tabs in one profile share a session. Disable password saving. Register four fresh identities with the role labels A, B, reviewer and manager. Choose unique usernames and emails under example.com. Keep all passwords local.
- [ ] Before staff sign-in, an authorized operator can assign the two staff roles **only in the disposable local database**. In psql, check the connection and supply the two newly registered usernames. Run these statements interactively.

```sql
\conninfo
\prompt 'Fresh reviewer username: ' reviewer
\prompt 'Fresh manager username: ' manager
BEGIN;
UPDATE bank_users SET role = 'EMPLOYEE'
WHERE username = :'reviewer' AND role = 'CUSTOMER'
RETURNING user_id, username, role;
UPDATE bank_users SET role = 'ADMIN'
WHERE username = :'manager' AND role = 'CUSTOMER'
RETURNING user_id, username, role;
```

Check both returned rows. Run `COMMIT;` only if each statement identified exactly one intended test user. Otherwise run `ROLLBACK;` and check the database and names. Sign in fresh after committing.

- [ ] Confirm four correct dashboard roles. Keep a second tab in A's profile for the logout check. Record actual account IDs on a private cue sheet.

## Live sequence

1. **A** submits two individual applications, I and D. Apply jointly with B twice, recording J and C. Have B accept J before creating C, then decline C. Confirm the invitation count returns to zero. C stays pending because the invitation decision changes ownership.
2. **Reviewer** searches for A and checks the account IDs. Approve I and J, deny D and leave C for cancellation. Show A's tracker and the identical J balance for B.
3. **A** tries a withdrawal above the available balance. Confirm it is blocked. Deposit $10.00 into I, withdraw $1.25 and transfer $2.50 from I to J. Cancel the first confirmation before confirming once. Refresh the dashboard and details. Expect I = $6.25, J = $2.50, combined = $8.75.
4. **Manager** searches for A, opens All Accounts and cancels C. Confirm I cannot be cancelled while funded. Deposit $0.50 to I, transfer $0.50 from I to J, then withdraw $0.50 from J. The two balances return to $6.25 and $2.50.
5. **B** tries A's individual account URL. No private balance should appear. **A** opens `/admin/accounts` and should reach Access Denied. Log out of A's profile. Verify the second tab and browser Back cannot recover protected information.

**If something fails**, stop at the affected step. Refresh balances before deciding whether a write committed. Never repeat a write to fix a display problem. For a new rehearsal use new identities and new application IDs. If registration is unavailable, use prearranged local test users or walk through [recorded evidence](release.md). Label recorded results clearly. The separate regression run includes two additional transfers and ends at $6.49 and $2.26.

## Handoff

- [ ] Confirm speaker availability, screen sharing, timing, fallback and a full rehearsal.
- [ ] Agree on remaining limits, the test environment substitution and presentation readiness.
- [ ] Verify [main](https://github.com/adams-x0/fullstack-banking-app/tree/main), the [release checklist](release.md), contribution records and team Jira board.
- [ ] Confirm the required training submission format, links, owner and deadline. Submit only after the team approves.
