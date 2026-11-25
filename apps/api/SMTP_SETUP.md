# Resend transactional email setup

The app sends password recovery OTPs through SMTP. Configure Resend once transactional invitation email is enabled as well.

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

5. On the login page, choose **Forgot password?**, enter an account email you can access and that is allowed by the sender/domain setup, retrieve the code, verify it, choose a new password, and sign in with that password.

See [Resend's official SMTP guide](https://resend.com/docs/send-with-smtp). Keep `.env` private. For production, use a verified sender domain and the provider's recommended DNS authentication settings.
