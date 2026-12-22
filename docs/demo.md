# Arcstone Bank presentation and live demonstration

**Prepared for rehearsal.** The speaking assignments below are proposals. A team rehearsal, approval and submission have not been recorded.

Open the downloaded [HTML deck](presentation.html) locally and use the arrow keys or Back and Next. The [PDF](presentation.pdf) works offline. Allow 12 minutes plus questions.

| Slide | Suggested speaker | Time | Cue |
| --- | --- | --- | --- |
| 1. Overview and objectives | Kaveh | 0:30 | Introduce a joint application and the three roles. |
| 2. Full-stack architecture | Adams | 1:00 | Follow a request through Angular, the proxy, Spring Security, DTOs and JPA. |
| 3. Database design | Alexander | 1:00 | Explain how two accepted owners can share one account balance. |
| 4. Authentication and security | Adams | 1:00 | Show the session check and token refresh by request name. Keep headers and payloads hidden. |
| 5. Customer | Binyam | 2:30 | Submit and respond to applications. Pause for slide 6, then demonstrate all three money actions. |
| 6. Employee | Adams | 1:30 | Search for the applicant and review the IDs before approval or denial. Give control back to Binyam. |
| 7. Administrator | Alexander | 1:30 | Show all accounts, cancel a pending zero-balance account and perform the three authorized writes. |
| 8. Testing | Kaveh | 1:00 | Contrast the normal demo balances with the separate fault-injection test below. |
| 9. Scrum and collaboration | All, led by Kaveh | 1:00 | Each speaker names a contribution and a dependency. Use [Git history](https://github.com/adams-x0/fullstack-banking-app/commits/main/) and [BANK-58](../frontend/docs/bank-58-integration-review.md). |
| 10. Results and improvements | Kaveh | 1:00 | Review limitations, outstanding handoffs and questions. |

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
