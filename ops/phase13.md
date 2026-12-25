# Ricozz portal operations

In Sales → Documents, review and approve terms. Choose Share in portal only after checking that the verified account represents the named company. The customer opens /portal, reviews the summary, accepts or declines and can sign after acceptance. Revising a shared offer withdraws that revision. Sharing creates no external message.

The receipt contains the exact signed JSON text, a one-use browser-generated P-256 public key in base64 SPKI and the base64 IEEE P1363 ECDSA signature over UTF-8 text with SHA-256. The server checks the authenticated recipient and revision. The key is not certified by an external identity provider. This does not sign an external lease file.

In Sales → Referrals, expand a broker to link a verified tenant or landlord account after confirming ownership. Revoke the link to remove access. Linked accounts see only their own referral identifiers, stages, agreed fees and payment dates at /portal.

## Provider activation

Keep credentials in the API deployment environment. Set RICOZZ_OUTREACH_WORKSPACE to the pilot workspace ID only. Configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS and SMTP_FROM for a verified sender, disable DEV_EMAIL_CAPTURE, and set RICOZZ_VERIFIED_FROM equal to SMTP_FROM after verification. The Resend test domain is excluded from CRM delivery.

For Meta, configure WA_TOKEN with messaging permission, WA_PHONE_ID, WA_VERSION (supported Graph version including v), WA_TEMPLATE and WA_LANGUAGE for an approved one-body-variable template. The saved draft fills the single variable. Redeploy API after configuration. Admins must save the draft and confirm consent and submission. Verify provider history before retrying any uncertain submission. Submitted does not mean delivered. No automatic bulk dispatch.

Use /landlord/start to begin an application. The first-ten worksheet is a private research checklist. Keep completed evidence and private contact data out of Git. Require current availability, documented authority and company and ownership review before approval.
