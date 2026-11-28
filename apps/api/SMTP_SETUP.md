# Resend transactional email setup

The app sends password recovery OTPs and new workspace owner verification codes through SMTP.

For local development without a verified sending domain, set `DEV_EMAIL_CAPTURE=true` in `apps/api/.env` and keep `NODE_ENV=development`. Restart the API, submit a signup or password-reset request, then open `http://localhost:3000/dev-mailbox` to read the captured code. This mode stores messages in API memory, sends nothing externally, and is rejected when `NODE_ENV` is not `development`. Do not enable it in deployed environments.

1. Create a Resend account and generate an SMTP/API key.
2. Verify the sending domain in Resend and add the DNS records it provides. For local testing, use the Resend-provided test sender and permitted recipient shown in your account dashboard.
3. Set these values in `apps/api/.env`:

   ```dotenv
   SMTP_HOST=smtp.resend.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=resend
   SMTP_PASS=
   SMTP_FROM=Tenant Workspace <no-reply@your-verified-domain.com>
   SMTP_REPLY_TO=
   ```

   Treat the API key as a password. Never paste it into chat or commit it.

4. Restart the API so it loads the updated environment:

   ```powershell
   npm run dev:api
   ```

5. To test password recovery, choose **Forgot password?** on the login page, enter an account email you can access and that is allowed by the sender/domain setup, retrieve the code, verify it, choose a new password, and sign in with that password.
6. To test workspace creation, open **Create workspace**, submit the workspace and owner details using an email address allowed by the sender/domain setup, retrieve the verification code, and enter it to activate the workspace.

See [Resend's official SMTP guide](https://resend.com/docs/send-with-smtp). Keep `.env` private. For production, use a verified sender domain and the provider's recommended DNS authentication settings.
