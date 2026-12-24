# Arcstone Bank delivery progress

| Ticket | Status | Verified work and remaining items |
| --- | --- | --- |
| [BANK-71](https://akhavankaveh.atlassian.net/browse/BANK-71) | Done | Spring Boot Docker build and EC2 deployment passed. Local and tunneled Postman login and accounts requests returned HTTP 200. The [EC2 runbook](../backend/docs/EC2-DEPLOYMENT.md) is merged. |
| [BANK-72](https://akhavankaveh.atlassian.net/browse/BANK-72) | In Progress | CI passed with dedicated PostgreSQL. Docker packaging passed. EC2 deployment and rollback passed in bank-72-ci-check #11. Automated S3 publishing passed in spring-fullstack-cloud #16. The public Nginx frontend rollback passed in bank-72-https-frontend-drill #2. Restricted Jenkins management access and a least-privilege instance role remain open. Confirm whether S3-hosted rollback is required. |
| [BANK-73](https://akhavankaveh.atlassian.net/browse/BANK-73) and [BANK-79](https://akhavankaveh.atlassian.net/browse/BANK-79) | Hosting verification | The public Nginx HTTPS demo passed login and My Accounts on a phone and laptop. S3 publishing and Nginx rollback were verified on their respective targets. Private S3 and CloudFront hosting is documented in the [frontend deployment guide](../frontend/docs/deployment.md). |
| [BANK-76](https://akhavankaveh.atlassian.net/browse/BANK-76) | Presentation preparation | Architecture, security and employee review are ready for rehearsal. See the [team demo plan](demo.md). |

[Public demo](https://18.191.18.36/login) · [Backend rollback evidence](https://akhavankaveh.atlassian.net/browse/BANK-72?focusedCommentId=10055) · [Frontend rollback evidence](https://akhavankaveh.atlassian.net/browse/BANK-72?focusedCommentId=10058)
