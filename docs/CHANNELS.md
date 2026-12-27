# Connect the real channels

All free, none needs a registered business. Settings go in Vercel (Production), then redeploy. `/control` shows what is connected. Replace `SITE` with your own address.

A real message goes only to someone who wrote to us first on that channel, so test students can never be messaged by accident.

## Email (Resend)
1. Make an account at resend.com. **Use the email you will play the student with:** without your own domain, Resend sends only to that address.
2. API Keys: create one with full access. This is `RESEND_API_KEY`.
3. Emails, Receiving: copy your address ending in `.resend.app`, for example `admissions@abc.resend.app`. This is `RESEND_INBOX`.
4. Webhooks: add `SITE/api/webhooks/resend` with the event `email.received`. Its signing secret is `RESEND_WEBHOOK_SECRET`.
5. Test: email that address.
6. **To reply to anyone, not only yourself:** use a Gmail account. Turn on 2-Step Verification, make an app password at myaccount.google.com/apppasswords, and set `SMTP_USER` (the Gmail address) and `SMTP_PASSWORD` (the app password). Students see that Gmail address, and their answers still come to the CRM. A normal Gmail account sends about 500 emails a day.

For a real college: verify its domain, then set `RESEND_FROM`.

## SMS, quick way (Twilio)
Uses the trial number Twilio gives you, so no texts of yours are involved. Set `TWILIO_SMS_FROM` to it, redeploy, then press **Connect number** on `/control`. Texting a foreign number costs international rates, and a trial account can only text numbers you have verified.

## SMS, with an Android phone
The open-source [SMS Gateway for Android](https://sms-gate.app) turns a phone's own SIM into the college's SMS number.

**Use a spare phone if you can.** The app passes every text the phone gets through its server to ours, bank codes included. We keep only texts from known students, or ones that start with `EDU`, and drop the rest without saving or logging them.
1. Install it, turn on **Cloud server**, and go online. The Home tab shows a user name and password: `SMS_GATE_USER`, `SMS_GATE_PASSWORD`.
2. In Settings, Webhooks, copy the signing key: `SMS_GATE_SIGNING_KEY`.
3. After redeploying, press **Connect number** on `/control`.
4. Test: from another phone, text `EDU BBA fees?`
5. **On your own phone:** switch the app on only while testing and recording. Afterwards, turn off Cloud server and uninstall it.

For a real college: use a registered (DLT) SMS sender. A personal SIM is for the demo and small volumes only.

## WhatsApp, quick way (Twilio)
No Meta account or business check. Uses Twilio's shared test number, for testing only.
1. Sign up at twilio.com with your own mobile number. From the Console home, copy the Account SID (`TWILIO_ACCOUNT_SID`) and Auth Token (`TWILIO_AUTH_TOKEN`).
2. Open Try it out, WhatsApp, and send the join message from your phone. The number it shows is `TWILIO_WHATSAPP_FROM`, for example `+14155238886`.
3. In that page's inbound settings, choose a custom webhook: `SITE/api/webhooks/twilio`, method POST.
4. Redeploy, then send the number a WhatsApp message. Trial accounts may limit free-form replies: if a reply is refused, the CRM says so and does not show it as sent.

## WhatsApp, proper way (Meta)
1. At developers.facebook.com, create an app with the WhatsApp use case. Meta gives you a test number.
2. API Setup: add your own number as a recipient. Copy the **Phone number ID** (`WHATSAPP_PHONE_ID`) and a token (`WHATSAPP_TOKEN`). The temporary token expires within a day.
3. App settings, Basic: copy the **App secret** (`WHATSAPP_APP_SECRET`).
4. Make up any long word for `WHATSAPP_VERIFY_TOKEN`. Save all four in Vercel and redeploy.
5. Webhooks: address `SITE/api/webhooks/meta`, the same verify word, and subscribe to `messages`.
6. Test: send a WhatsApp message to the test number.

## Call relay (Cloudflare)
Create a TURN key at dash.cloudflare.com under Realtime. Its ID is `TURN_KEY_ID`, its token `TURN_KEY_API_TOKEN`. Many mobile networks need this for browser calls to connect.
