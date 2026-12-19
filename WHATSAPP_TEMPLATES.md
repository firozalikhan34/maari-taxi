# MaariGadi WhatsApp templates

Create these four templates in the same WhatsApp Business Account as the sending phone number. Select `English (US)` (`en_US`) for each one. The names below match the server environment variables and the positional values already sent by the app. Submit example values for every variable in WhatsApp Manager, then wait for `APPROVED` status before enabling WhatsApp OTP.

## 1. Login and registration OTP

- Name: `maarigadi_login_otp`
- Category: **Authentication**
- OTP button: **Copy code**
- Security recommendation: **On**
- Code expiration warning: **5 minutes** (the app also expires codes after five minutes)
- Body: Meta's fixed authentication text with OTP code `{{1}}`; do not enter custom body text.
- Example OTP: `482913`

Meta does not allow a custom company name in the authentication body. Set the WhatsApp business display name to **MaariGadi** so the sender is identifiable. The same template covers customer login and driver registration/login.

## 2. Ride confirmation

- Name: `maarigadi_ride_confirmed`
- Category: **Utility**
- Body:

```text
Hello {{1}}, your MaariGadi ride is confirmed.
Booking ID: {{2}}
Route: {{3}}
Pickup: {{4}}
Fare: {{5}}
You can view your trip details in your MaariGadi account.
```

| Variable | Meaning | Example |
| --- | --- | --- |
| `{{1}}` | Customer or driver name | `Aarav` |
| `{{2}}` | Booking ID | `BK-2026-12345` |
| `{{3}}` | Pickup to drop route | `Pune to Mumbai` |
| `{{4}}` | Pickup date and time | `25 Dec 2026 10:00 AM` |
| `{{5}}` | Fare | `Rs 3,050` |

## 3. Ride completion and fare

- Name: `maarigadi_ride_completed`
- Category: **Utility**
- Body:

```text
Hello {{1}}, your MaariGadi ride {{2}} is complete.
Total fare: {{3}}
Fare details: {{4}}
You can view the completed trip in your MaariGadi account.
```

| Variable | Meaning | Example |
| --- | --- | --- |
| `{{1}}` | Customer or driver name | `Aarav` |
| `{{2}}` | Booking ID | `BK-2026-12345` |
| `{{3}}` | Total fare | `Rs 3,050` |
| `{{4}}` | Saved fare breakdown | `Distance Rs 2,700, Driver allowance Rs 350` |

## 4. Admin service update

- Name: `maarigadi_service_update`
- Category: **Utility**, for specific operational updates only
- Body:

```text
Hello {{1}}, MaariGadi has a service update about your ride or driver account:
{{2}}
For help, contact MaariGadi support.
```

| Variable | Meaning | Example |
| --- | --- | --- |
| `{{1}}` | Customer or driver name | `Aarav` |
| `{{2}}` | Operational update | `Your document review is complete.` |

Use this template for relevant service updates to opted-in recipients. Do not put offers or promotions in `{{2}}`; those need a separate Marketing template. Meta may reject a broad variable or reclassify the template. If that happens, use separate fixed-wording templates for each update type and adjust the admin sender accordingly.

## Server settings after approval

```dotenv
WHATSAPP_TEMPLATE_LANGUAGE=en_US
WHATSAPP_TEMPLATE_OTP=maarigadi_login_otp
WHATSAPP_TEMPLATE_RIDE_CONFIRMED=maarigadi_ride_confirmed
WHATSAPP_TEMPLATE_RIDE_COMPLETED=maarigadi_ride_completed
WHATSAPP_TEMPLATE_ADMIN_MESSAGE=maarigadi_service_update
```

The access token and phone number ID belong only in the API server environment, not this document or the frontend. The OTP sender supplies the same code in both the body and Copy code button as required by Meta. For template rules, see [Meta authentication templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/authentication-templates), [Meta Copy code templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/copy-code-button-authentication-templates), and [Meta template management](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/).
