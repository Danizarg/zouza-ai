// Zouza's sign-up and password emails for Supabase Auth. Every link is on zouza.ai (the stock
// templates link to a supabase.co address, which mail filters treat as suspicious under a zouza.ai
// sender) and is only used up when the person presses a button on our page.
// Supabase fills in {{ .TokenHash }}, {{ .RedirectTo }} and {{ .Data }} (Go templates).
const WORDS = {
  en: { confirm: ["Confirm your email for Zouza", "You created a Zouza account with this address. Confirm it to finish.", "Confirm my email"], reset: ["Choose a new Zouza password", "Someone asked for a new password for your Zouza account.", "Choose a new password"], ignore: "If this wasn't you, ignore this email. Nothing changes." },
  de: { confirm: ["Bestätigen Sie Ihre E-Mail für Zouza", "Sie haben mit dieser Adresse ein Zouza-Konto erstellt. Bestätigen Sie sie, um fertig zu werden.", "E-Mail bestätigen"], reset: ["Neues Zouza-Passwort wählen", "Jemand hat ein neues Passwort für Ihr Zouza-Konto angefordert.", "Neues Passwort wählen"], ignore: "Wenn Sie das nicht waren, ignorieren Sie diese E-Mail. Es ändert sich nichts." },
  es: { confirm: ["Confirma tu correo para Zouza", "Has creado una cuenta de Zouza con esta dirección. Confírmala para terminar.", "Confirmar mi correo"], reset: ["Elige una nueva contraseña de Zouza", "Alguien ha pedido una nueva contraseña para tu cuenta de Zouza.", "Elegir nueva contraseña"], ignore: "Si no has sido tú, ignora este correo. No cambia nada." },
  ca: { confirm: ["Confirma el correu per a Zouza", "Has creat un compte de Zouza amb aquesta adreça. Confirma-la per acabar.", "Confirma el meu correu"], reset: ["Tria una contrasenya nova de Zouza", "Algú ha demanat una contrasenya nova per al teu compte de Zouza.", "Tria una contrasenya nova"], ignore: "Si no has estat tu, ignora aquest correu. No canviarà res." },
  fr: { confirm: ["Confirmez votre e-mail pour Zouza", "Vous avez créé un compte Zouza avec cette adresse. Confirmez-la pour terminer.", "Confirmer mon e-mail"], reset: ["Choisissez un nouveau mot de passe Zouza", "Un nouveau mot de passe a été demandé pour votre compte Zouza.", "Choisir un nouveau mot de passe"], ignore: "Si ce n'était pas vous, ignorez cet e-mail. Rien ne change." },
  it: { confirm: ["Conferma la tua email per Zouza", "Hai creato un account Zouza con questo indirizzo. Confermalo per finire.", "Conferma la mia email"], reset: ["Scegli una nuova password Zouza", "È stata richiesta una nuova password per il tuo account Zouza.", "Scegli una nuova password"], ignore: "Se non sei stato tu, ignora questa email. Non cambia nulla." },
  pt: { confirm: ["Confirme o seu e-mail na Zouza", "Criou uma conta Zouza com este endereço. Confirme-o para concluir.", "Confirmar o meu e-mail"], reset: ["Escolha uma nova palavra-passe Zouza", "Alguém pediu uma nova palavra-passe para a sua conta Zouza.", "Escolher nova palavra-passe"], ignore: "Se não foi o próprio, ignore este e-mail. Nada muda." },
  nl: { confirm: ["Bevestig je e-mailadres voor Zouza", "Je hebt met dit adres een Zouza-account gemaakt. Bevestig het om af te ronden.", "E-mailadres bevestigen"], reset: ["Kies een nieuw Zouza-wachtwoord", "Iemand heeft een nieuw wachtwoord voor je Zouza-account aangevraagd.", "Nieuw wachtwoord kiezen"], ignore: "Was jij dit niet, negeer deze e-mail dan. Er verandert niets." },
  pl: { confirm: ["Potwierdź swój e-mail w Zouza", "Na ten adres założono konto Zouza. Potwierdź go, aby dokończyć.", "Potwierdzam e-mail"], reset: ["Ustaw nowe hasło do Zouza", "Ktoś poprosił o nowe hasło do Twojego konta Zouza.", "Ustaw nowe hasło"], ignore: "Jeśli to nie Ty, zignoruj tę wiadomość. Nic się nie zmieni." },
  sv: { confirm: ["Bekräfta din e-post för Zouza", "Du har skapat ett Zouza-konto med den här adressen. Bekräfta den för att bli klar.", "Bekräfta min e-post"], reset: ["Välj ett nytt lösenord för Zouza", "Någon har begärt ett nytt lösenord till ditt Zouza-konto.", "Välj ett nytt lösenord"], ignore: "Om det inte var du kan du bortse från mejlet. Inget ändras." },
  da: { confirm: ["Bekræft din e-mail til Zouza", "Du har oprettet en Zouza-konto med denne adresse. Bekræft den for at blive færdig.", "Bekræft min e-mail"], reset: ["Vælg en ny adgangskode til Zouza", "Nogen har bedt om en ny adgangskode til din Zouza-konto.", "Vælg en ny adgangskode"], ignore: "Hvis det ikke var dig, kan du se bort fra denne e-mail. Intet ændres." },
  nb: { confirm: ["Bekreft e-posten din for Zouza", "Du har opprettet en Zouza-konto med denne adressen. Bekreft den for å fullføre.", "Bekreft e-posten min"], reset: ["Velg et nytt Zouza-passord", "Noen har bedt om nytt passord til Zouza-kontoen din.", "Velg nytt passord"], ignore: "Hvis dette ikke var deg, kan du se bort fra e-posten. Ingenting endres." },
  fi: { confirm: ["Vahvista sähköpostisi Zouzaa varten", "Loit Zouza-tilin tällä osoitteella. Viimeistele vahvistamalla se.", "Vahvista sähköpostini"], reset: ["Valitse uusi Zouza-salasana", "Zouza-tilillesi pyydettiin uutta salasanaa.", "Valitse uusi salasana"], ignore: "Jos se et ollut sinä, voit jättää tämän viestin huomiotta. Mikään ei muutu." },
  cs: { confirm: ["Potvrďte svůj e-mail pro Zouza", "Na tuto adresu byl vytvořen účet Zouza. Pro dokončení ji potvrďte.", "Potvrdit e-mail"], reset: ["Zvolte nové heslo k Zouza", "Někdo požádal o nové heslo k vašemu účtu Zouza.", "Zvolit nové heslo"], ignore: "Pokud jste to nebyli vy, e-mail ignorujte. Nic se nezmění." },
  ro: { confirm: ["Confirmă-ți e-mailul pentru Zouza", "Ai creat un cont Zouza cu această adresă. Confirm-o pentru a finaliza.", "Confirmă e-mailul"], reset: ["Alege o parolă Zouza nouă", "Cineva a cerut o parolă nouă pentru contul tău Zouza.", "Alege o parolă nouă"], ignore: "Dacă nu ai fost tu, ignoră acest e-mail. Nimic nu se schimbă." },
  el: { confirm: ["Επιβεβαιώστε το email σας για το Zouza", "Δημιουργήσατε λογαριασμό Zouza με αυτή τη διεύθυνση. Επιβεβαιώστε τη για να ολοκληρώσετε.", "Επιβεβαίωση email"], reset: ["Επιλέξτε νέο κωδικό Zouza", "Κάποιος ζήτησε νέο κωδικό για τον λογαριασμό σας στο Zouza.", "Επιλογή νέου κωδικού"], ignore: "Αν δεν ήσασταν εσείς, αγνοήστε αυτό το email. Δεν αλλάζει τίποτα." },
  ru: { confirm: ["Подтвердите почту для Zouza", "На этот адрес создан аккаунт Zouza. Подтвердите его, чтобы завершить.", "Подтвердить почту"], reset: ["Новый пароль для Zouza", "Кто-то запросил новый пароль для вашего аккаунта Zouza.", "Задать новый пароль"], ignore: "Если это были не вы, просто проигнорируйте письмо. Ничего не изменится." },
  uk: { confirm: ["Підтвердьте пошту для Zouza", "На цю адресу створено акаунт Zouza. Підтвердьте її, щоб завершити.", "Підтвердити пошту"], reset: ["Новий пароль для Zouza", "Хтось запросив новий пароль для вашого акаунта Zouza.", "Задати новий пароль"], ignore: "Якщо це були не ви, просто проігноруйте лист. Нічого не зміниться." },
  tr: { confirm: ["Zouza için e-postanızı onaylayın", "Bu adresle bir Zouza hesabı oluşturdunuz. Tamamlamak için onaylayın.", "E-postamı onayla"], reset: ["Yeni Zouza şifresi belirleyin", "Zouza hesabınız için yeni şifre istendi.", "Yeni şifre belirle"], ignore: "Bunu siz yapmadıysanız bu e-postayı yok sayın. Hiçbir şey değişmez." },
  ar: { confirm: ["أكّد بريدك الإلكتروني في Zouza", "أنشأت حسابًا في Zouza بهذا العنوان. أكّده للإتمام.", "تأكيد بريدي"], reset: ["اختر كلمة مرور جديدة لـ Zouza", "طلب أحدهم كلمة مرور جديدة لحسابك في Zouza.", "اختيار كلمة مرور جديدة"], ignore: "إن لم تكن أنت، فتجاهل هذه الرسالة. لن يتغير شيء." },
  fa: { confirm: ["ایمیل خود را برای Zouza تأیید کنید", "با این نشانی حساب Zouza ساختید. برای تکمیل آن را تأیید کنید.", "تأیید ایمیل"], reset: ["گذرواژه جدید Zouza انتخاب کنید", "کسی برای حساب Zouza شما گذرواژه جدید درخواست کرده است.", "انتخاب گذرواژه جدید"], ignore: "اگر شما نبوده‌اید، این ایمیل را نادیده بگیرید. چیزی تغییر نمی‌کند." },
  hi: { confirm: ["Zouza के लिए अपने ईमेल की पुष्टि करें", "आपने इस पते से Zouza खाता बनाया है। पूरा करने के लिए पुष्टि करें।", "मेरे ईमेल की पुष्टि करें"], reset: ["Zouza का नया पासवर्ड चुनें", "किसी ने आपके Zouza खाते के लिए नया पासवर्ड माँगा है।", "नया पासवर्ड चुनें"], ignore: "अगर यह आपने नहीं किया, तो इस ईमेल को अनदेखा करें। कुछ नहीं बदलेगा।" },
  zh: { confirm: ["验证您的 Zouza 邮箱", "您使用此邮箱创建了 Zouza 账户。请验证以完成注册。", "验证我的邮箱"], reset: ["设置新的 Zouza 密码", "有人为您的 Zouza 账户申请了新密码。", "设置新密码"], ignore: "如果这不是您本人操作，请忽略此邮件。不会有任何更改。" },
  ja: { confirm: ["Zouza のメールアドレス確認", "このアドレスで Zouza アカウントが作成されました。確認して登録を完了してください。", "メールアドレスを確認"], reset: ["Zouza の新しいパスワードを設定", "あなたの Zouza アカウントの新しいパスワードがリクエストされました。", "新しいパスワードを設定"], ignore: "お心当たりがない場合は、このメールを無視してください。何も変更されません。" },
  ko: { confirm: ["Zouza 이메일 인증", "이 주소로 Zouza 계정이 만들어졌습니다. 인증하여 가입을 완료하세요.", "이메일 인증하기"], reset: ["Zouza 새 비밀번호 설정", "회원님의 Zouza 계정에 새 비밀번호가 요청되었습니다.", "새 비밀번호 설정"], ignore: "본인이 요청한 것이 아니라면 이 이메일을 무시하세요. 아무것도 변경되지 않습니다." },
};
const SITE = "https://www.zouza.ai";
const others = Object.keys(WORDS).filter((l) => l !== "en");

/** The account's language in $l. */
const LANGUAGE = `{{ $l := "" }}{{ with .Data }}{{ with .locale }}{{ $l = . }}{{ end }}{{ end }}`;
/** One text in the account's language, English unless it has its own words. */
const pick = (of) => `${others.map((l, i) => `{{ ${i ? "else if" : "if"} eq $l "${l}" }}${of(WORDS[l])}`).join("")}{{ else }}${of(WORDS.en)}{{ end }}`;

function body(kind, type) {
  const link = `${SITE}/auth/confirm?token_hash={{ .TokenHash }}&type=${type}&back={{ .RedirectTo }}`;
  return `${LANGUAGE}<!doctype html><html dir="{{ if or (eq $l "ar") (eq $l "fa") }}rtl{{ else }}ltr{{ end }}"><head><meta charset="utf-8"></head><body style="margin:0;background:#fffbf9;font-family:Arial,Helvetica,sans-serif;color:#2a1712"><div style="max-width:520px;margin:0 auto;padding:32px 20px"><p style="margin:0 0 20px;font-size:18px;font-weight:bold">Zouza</p><h1 style="margin:0 0 12px;font-size:22px">${pick((w) => w[kind][0])}</h1><p style="margin:0 0 24px;font-size:16px;line-height:1.5">${pick((w) => w[kind][1])}</p><p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;background:#bf3013;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${pick((w) => w[kind][2])}</a></p><p style="margin:0;font-size:13px;line-height:1.5;color:#735c55">${pick((w) => w.ignore)}</p><p style="margin:24px 0 0;font-size:13px;color:#735c55">Zouza, zouza.ai</p></div></body></html>`;
}

export const AUTH_EMAILS = {
  mailer_subjects_confirmation: WORDS.en.confirm[0],
  mailer_templates_confirmation_content: body("confirm", "email"),
  mailer_subjects_recovery: WORDS.en.reset[0],
  mailer_templates_recovery_content: body("reset", "recovery"),
};

// Run directly, prints the subjects and templates to paste into Supabase, Authentication, Emails:
//   node scripts/supabase/auth-emails.mjs
if (process.argv[1]?.replace(/\\/g, "/").endsWith("/auth-emails.mjs")) {
  console.log(`CONFIRM SIGN UP\nSubject: ${AUTH_EMAILS.mailer_subjects_confirmation}\n\n${AUTH_EMAILS.mailer_templates_confirmation_content}\n\n\nRESET PASSWORD\nSubject: ${AUTH_EMAILS.mailer_subjects_recovery}\n\n${AUTH_EMAILS.mailer_templates_recovery_content}`);
}
