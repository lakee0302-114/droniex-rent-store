# DronieX database ආරක්ෂා කරන පියවර

මේ පියවර ඔයාම කරන්න ඕනේ. Code එක වෙනස් කළාට live database එක, rules, keys කිසිවක් වෙනස් වෙලා නැහැ.

## දැනට තිබෙන තත්ත්වය

Login නැතිව, ඕනෑම කෙනෙකුට මේවා **කියවන්න** පුළුවන් (live එකේ පරීක්ෂා කළා):

| Path | තිබෙන දේ |
|---|---|
| `/config/email` | Brevo API key |
| `/config/whatsapp` | පරණ UltraMsg instance ID සහ token (දැන් පාවිච්චි වෙන්නේ නැහැ) |
| `/config/telegram` | Telegram bot token |
| `/config/ntfy` | ntfy topic |
| `/reservations` | Customer NIC, phone, address |
| `/inventory` | Stock (මේක public වීම ප්‍රශ්නයක් නැහැ) |
| `/otps` | පරණ OTP records |

Rules ගොනුව අනුව ඕනෑම කෙනෙකුට **ලියන්න සහ මකන්නත්** පුළුවන් (live එකේ write test කළේ නැහැ). ඒ නිසා මේ keys සහ customer data දැනටමත් වෙන කෙනෙක් අතට ගිහින් ඇති කියලා හිතලා වැඩ කරන්න.

---

## අදියර 1: දැන්ම කරන්න (code push කරන්න ඕනේ නැහැ)

මේකෙන් keys වැහෙනවා. Customer bookings තාම open (ඒක අදියර 2).

1. **Backup:** Firebase Console → Realtime Database → Data → ⋮ → *Export JSON*. මේ file එකේ customer data තියෙන නිසා project folder එකට **දාන්න එපා**. දැනට තියෙන Rules text එකත් copy කරලා තියාගන්න (ආපහු හරවන්න ඕනේ වුණොත්).
2. **Interim rules:** Realtime Database → Rules → [database.rules.interim.json](database.rules.interim.json) එකේ තියෙන දේ paste කරලා **Publish**.
3. **Keys අලුත් කරන්න:**
   - **Brevo:** app.brevo.com → SMTP & API → API Keys → අලුත් key එකක් හදලා පරණ එක delete කරන්න. Email logs වල ඔයා නොයවපු emails තියෙනවද බලන්න.
   - **UltraMsg:** website එක තවදුරටත් පාවිච්චි කරන්නේ නැහැ. user.ultramsg.com → instance එක delete කරන්න (හෝ token එක අලුත් කරන්න).
   - **Telegram:** @BotFather → `/revoke`. Code එක Telegram පාවිච්චි කරන්නේ නැහැ, නිසා අලුත් token එක කොහෙවත් දාන්න ඕනේ නැහැ.
4. **Vercel → Project → Settings → Environment Variables:**
   - `EMAIL_API_KEY` = අලුත් Brevo key (`BREVO_API_KEY` කියලා පරණ එකක් තියෙනවා නම් මකන්න)
   - `ULTRAMSG_INSTANCE_ID`, `ULTRAMSG_TOKEN` තියෙනවා නම් මකන්න
   - ඊට පස්සේ Deployments → අන්තිම deployment → **Redeploy**.

Interim rules තියෙද්දී live site එකේ booking සහ admin වැඩ දිගටම වෙන්න ඕනේ. Live admin page එකේ email / ntfy / Telegram / security settings **save වෙන්නේ නැහැ**. Server එකට database එකේ settings කියවන්න බැරි නිසා email "on" කියලා සලකයි, store email එක `rentstore@droniex.lk` වෙයි. (මේ හැසිරීම code එක කියවලා කිව්වේ; live එකේ test කරලා නැහැ. Publish කළාම test booking එකක් කරලා notifications එනවද බලන්න.)

---

## අදියර 2: සම්පූර්ණ ආරක්ෂාව (අලුත් code deploy කරද්දී)

### A. Admin account

1. Firebase Console → Authentication → Users → ඔයාගේ admin user ගේ **User UID** copy කරන්න. ඔයා නොදන්න users ලා ඉන්නවා නම් මකන්න.
2. Realtime Database → Data → `admins` → child එකක් `<UID>` = `true` (boolean; `"true"` කියන text එක නෙවෙයි).
3. Authentication → Settings → User actions → **Enable create (sign-up)** off කරන්න.
4. Admin password එක දිග, වෙන කොතැනකවත් පාවිච්චි නොකරන එකක් කරන්න.

### B. Service account (server එකට පමණක්)

1. Firebase Console → Project settings → Service accounts → **Generate new private key**.
2. Base64 එක් පේළියක් විදියට clipboard එකට ගන්න (file name එක ඔයාගේ එකට වෙනස් කරන්න):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\YOUR-KEY-FILE.json")) | Set-Clipboard
```

3. Vercel env var `FIREBASE_SERVICE_ACCOUNT` එකට paste කරන්න. Localhost එකට `.env.local` එකේ `FIREBASE_SERVICE_ACCOUNT=...` පේළියක් දාන්න.
4. Download වුණු JSON file එක මකන්න. ඒක **කිසිම වෙලාවක project folder එකට දාන්න එපා** (local server එක folder එකේ files serve කරනවා).

මේ අගය නැත්නම් booking, availability, tracking, payment APIs **503** දෙනවා (localhost එකෙත්).

### C. ntfy topic

පරණ topic එක source code එකේ public. අලුත් random එකක් හදන්න:

```powershell
"droniex-" + [guid]::NewGuid().ToString('N')
```

ඒක ntfy app එකේ subscribe කරලා Vercel එකේ `NTFY_TOPIC` විදියට දාන්න. (Interim rules යටතේ `/config/ntfy` තාම public, ඒ නිසා අලුත් topic එක database එකේ save කරන්න එපා; env var එක පාවිච්චි කරන්න.)

### D. Deploy සහ rules

1. Payments නම් `PAYMENTS_LK_SECRET_KEY` Vercel එකේ තියෙනවද බලන්න. **මේ security වෙනස්කම් commit නොකළ booking-advance payment feature එකත් එක්ක මිශ්‍රයි**, ඒ නිසා deploy කළාම දෙකම live යනවා. `PAYMENTS_LK_WEBHOOK_SECRET` optional.
2. Code එක commit / push කරන්න (ලෑස්ති වුණාම පමණක්).
3. Live එකේ බලන්න: booking එකක්, availability calendar, order tracking, `/admin` login, admin එකේ test email.
4. Realtime Database → Rules → [database.rules.json](database.rules.json) paste කරලා **Publish**.
5. Data tab එකෙන් මකන්න: `config/email/apiKey`, `config/whatsapp`, `config/telegram`, `config/security`, `otps`.

---

## හරියට වැහුණද බලන්න

Status code එක විතරක් print වෙනවා, data print වෙන්නේ නැහැ:

```powershell
foreach ($p in 'config/email','config/whatsapp','config/telegram','reservations','otps','inventory') { try { "$((Invoke-WebRequest "https://droniex-rent-store-default-rtdb.asia-southeast1.firebasedatabase.app/$p.json?shallow=true" -UseBasicParsing).StatusCode)  $p" } catch { "$([int]$_.Exception.Response.StatusCode)  $p" } }
```

| Path | අදියර 1 පස්සේ | අදියර 2 පස්සේ |
|---|---|---|
| config/*, otps | 401 | 401 |
| reservations | 200 (තාම open) | 401 |
| inventory | 200 | 200 |

## තවම නොවිසඳුණු දේවල්

- `/api/booking` සහ `/api/track` වලට rate limit නැහැ. කෙනෙකුට fake bookings ගොඩක් දාන්න හෝ order ID අනුමාන කරන්න උත්සාහ කරන්න පුළුවන් (track එකෙන් phone, NIC, address දෙන්නේ නැහැ).
- Customer data කලින් public තිබුණු නිසා, export එකේ වෙනස් කරපු හෝ අමුතු records තියෙනවද බලන්න.
