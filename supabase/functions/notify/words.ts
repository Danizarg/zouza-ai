// The words of Zouza's alert emails, by language. No imports, so it runs outside Deno too.
// A language that isn't here gets English. {title}, {name}, {date}, {guests} are filled in.
export type Words = {
  messageSubject: string; messageBody: string; messageButton: string;
  requestSubject: Record<"viewing" | "stay" | "move_in", string>; requestBody: Record<"viewing" | "stay" | "move_in", string>;
  date: string; guests: string; noDate: string; requestButton: string;
  someone: string; home: string; why: string; settings: string; dir?: "rtl";
};

export const WORDS: Record<string, Words> = {
  en: {
    messageSubject: "New message about {title}", messageBody: "You have a new message about \"{title}\".", messageButton: "Read and reply",
    requestSubject: { viewing: "Viewing request for {title}", stay: "Stay request for {title}", move_in: "Move-in request for {title}" },
    requestBody: { viewing: "{name} asked to view \"{title}\".", stay: "{name} asked to stay at \"{title}\".", move_in: "{name} asked to move into \"{title}\"." },
    date: "Date: {date}", guests: "Guests: {guests}", noDate: "not given", requestButton: "Confirm or decline",
    someone: "Someone", home: "your home", why: "You get this email because you have a Zouza account.", settings: "Turn these alerts off",
  },
  de: {
    messageSubject: "Neue Nachricht zu {title}", messageBody: "Sie haben eine neue Nachricht zu „{title}“.", messageButton: "Lesen und antworten",
    requestSubject: { viewing: "Besichtigungsanfrage für {title}", stay: "Aufenthaltsanfrage für {title}", move_in: "Einzugsanfrage für {title}" },
    requestBody: { viewing: "{name} möchte „{title}“ besichtigen.", stay: "{name} möchte in „{title}“ übernachten.", move_in: "{name} möchte in „{title}“ einziehen." },
    date: "Datum: {date}", guests: "Gäste: {guests}", noDate: "nicht angegeben", requestButton: "Bestätigen oder ablehnen",
    someone: "Jemand", home: "Ihre Immobilie", why: "Sie erhalten diese E-Mail, weil Sie ein Zouza-Konto haben.", settings: "Diese Benachrichtigungen ausschalten",
  },
  es: {
    messageSubject: "Nuevo mensaje sobre {title}", messageBody: "Tienes un mensaje nuevo sobre «{title}».", messageButton: "Leer y responder",
    requestSubject: { viewing: "Solicitud de visita para {title}", stay: "Solicitud de estancia para {title}", move_in: "Solicitud de entrada para {title}" },
    requestBody: { viewing: "{name} quiere visitar «{title}».", stay: "{name} quiere alojarse en «{title}».", move_in: "{name} quiere mudarse a «{title}»." },
    date: "Fecha: {date}", guests: "Huéspedes: {guests}", noDate: "sin indicar", requestButton: "Confirmar o rechazar",
    someone: "Alguien", home: "tu vivienda", why: "Recibes este correo porque tienes una cuenta en Zouza.", settings: "Desactivar estos avisos",
  },
  ca: {
    messageSubject: "Missatge nou sobre {title}", messageBody: "Tens un missatge nou sobre «{title}».", messageButton: "Llegeix i respon",
    requestSubject: { viewing: "Sol·licitud de visita per a {title}", stay: "Sol·licitud d'estada per a {title}", move_in: "Sol·licitud d'entrada per a {title}" },
    requestBody: { viewing: "{name} ha demanat visitar «{title}».", stay: "{name} ha demanat allotjar-se a «{title}».", move_in: "{name} ha demanat traslladar-se a «{title}»." },
    date: "Data: {date}", guests: "Persones: {guests}", noDate: "sense indicar", requestButton: "Confirma o rebutja",
    someone: "Algú", home: "el teu habitatge", why: "Reps aquest correu perquè tens un compte de Zouza.", settings: "Desactiva aquests avisos",
  },
  fr: {
    messageSubject: "Nouveau message à propos de {title}", messageBody: "Vous avez un nouveau message à propos de « {title} ».", messageButton: "Lire et répondre",
    requestSubject: { viewing: "Demande de visite pour {title}", stay: "Demande de séjour pour {title}", move_in: "Demande d'emménagement pour {title}" },
    requestBody: { viewing: "{name} souhaite visiter « {title} ».", stay: "{name} souhaite séjourner à « {title} ».", move_in: "{name} souhaite emménager à « {title} »." },
    date: "Date : {date}", guests: "Personnes : {guests}", noDate: "non indiquée", requestButton: "Confirmer ou refuser",
    someone: "Quelqu'un", home: "votre logement", why: "Vous recevez cet e-mail parce que vous avez un compte Zouza.", settings: "Désactiver ces alertes",
  },
  it: {
    messageSubject: "Nuovo messaggio su {title}", messageBody: "Hai un nuovo messaggio su \"{title}\".", messageButton: "Leggi e rispondi",
    requestSubject: { viewing: "Richiesta di visita per {title}", stay: "Richiesta di soggiorno per {title}", move_in: "Richiesta di trasloco per {title}" },
    requestBody: { viewing: "{name} ha chiesto di visitare \"{title}\".", stay: "{name} ha chiesto di soggiornare in \"{title}\".", move_in: "{name} ha chiesto di trasferirsi in \"{title}\"." },
    date: "Data: {date}", guests: "Ospiti: {guests}", noDate: "non indicata", requestButton: "Conferma o rifiuta",
    someone: "Qualcuno", home: "la tua casa", why: "Ricevi questa email perché hai un account Zouza.", settings: "Disattiva questi avvisi",
  },
  pt: {
    messageSubject: "Nova mensagem sobre {title}", messageBody: "Tem uma nova mensagem sobre \"{title}\".", messageButton: "Ler e responder",
    requestSubject: { viewing: "Pedido de visita para {title}", stay: "Pedido de estadia para {title}", move_in: "Pedido de mudança para {title}" },
    requestBody: { viewing: "{name} pediu para visitar \"{title}\".", stay: "{name} pediu para ficar em \"{title}\".", move_in: "{name} pediu para se mudar para \"{title}\"." },
    date: "Data: {date}", guests: "Hóspedes: {guests}", noDate: "não indicada", requestButton: "Confirmar ou recusar",
    someone: "Alguém", home: "a sua casa", why: "Recebe este e-mail porque tem uma conta Zouza.", settings: "Desativar estes alertas",
  },
  nl: {
    messageSubject: "Nieuw bericht over {title}", messageBody: "Je hebt een nieuw bericht over \"{title}\".", messageButton: "Lezen en antwoorden",
    requestSubject: { viewing: "Bezichtigingsaanvraag voor {title}", stay: "Verblijfsaanvraag voor {title}", move_in: "Intrekaanvraag voor {title}" },
    requestBody: { viewing: "{name} wil \"{title}\" bezichtigen.", stay: "{name} wil in \"{title}\" verblijven.", move_in: "{name} wil in \"{title}\" komen wonen." },
    date: "Datum: {date}", guests: "Gasten: {guests}", noDate: "niet opgegeven", requestButton: "Bevestigen of afwijzen",
    someone: "Iemand", home: "je woning", why: "Je ontvangt deze e-mail omdat je een Zouza-account hebt.", settings: "Deze meldingen uitzetten",
  },
  pl: {
    messageSubject: "Nowa wiadomość: {title}", messageBody: "Masz nową wiadomość dotyczącą „{title}”.", messageButton: "Przeczytaj i odpisz",
    requestSubject: { viewing: "Prośba o oglądanie: {title}", stay: "Prośba o pobyt: {title}", move_in: "Prośba o wprowadzenie: {title}" },
    requestBody: { viewing: "{name} prosi o możliwość obejrzenia „{title}”.", stay: "{name} prosi o pobyt w „{title}”.", move_in: "{name} prosi o możliwość wprowadzenia się do „{title}”." },
    date: "Data: {date}", guests: "Liczba gości: {guests}", noDate: "nie podano", requestButton: "Potwierdź lub odrzuć",
    someone: "Ktoś", home: "Twoja nieruchomość", why: "Otrzymujesz tę wiadomość, ponieważ masz konto Zouza.", settings: "Wyłącz te powiadomienia",
  },
  sv: {
    messageSubject: "Nytt meddelande om {title}", messageBody: "Du har ett nytt meddelande om ”{title}”.", messageButton: "Läs och svara",
    requestSubject: { viewing: "Visningsförfrågan för {title}", stay: "Vistelseförfrågan för {title}", move_in: "Inflyttningsförfrågan för {title}" },
    requestBody: { viewing: "{name} vill se ”{title}”.", stay: "{name} vill bo en period i ”{title}”.", move_in: "{name} vill flytta in i ”{title}”." },
    date: "Datum: {date}", guests: "Gäster: {guests}", noDate: "inte angivet", requestButton: "Bekräfta eller avböj",
    someone: "Någon", home: "din bostad", why: "Du får det här mejlet för att du har ett Zouza-konto.", settings: "Stäng av de här aviseringarna",
  },
  da: {
    messageSubject: "Ny besked om {title}", messageBody: "Du har en ny besked om ”{title}”.", messageButton: "Læs og svar",
    requestSubject: { viewing: "Anmodning om fremvisning af {title}", stay: "Anmodning om ophold i {title}", move_in: "Anmodning om indflytning i {title}" },
    requestBody: { viewing: "{name} vil gerne se ”{title}”.", stay: "{name} vil gerne bo en periode i ”{title}”.", move_in: "{name} vil gerne flytte ind i ”{title}”." },
    date: "Dato: {date}", guests: "Gæster: {guests}", noDate: "ikke oplyst", requestButton: "Bekræft eller afvis",
    someone: "Nogen", home: "din bolig", why: "Du får denne e-mail, fordi du har en Zouza-konto.", settings: "Slå disse notifikationer fra",
  },
  nb: {
    messageSubject: "Ny melding om {title}", messageBody: "Du har en ny melding om «{title}».", messageButton: "Les og svar",
    requestSubject: { viewing: "Visningsforespørsel for {title}", stay: "Forespørsel om opphold i {title}", move_in: "Forespørsel om innflytting i {title}" },
    requestBody: { viewing: "{name} har bedt om visning av «{title}».", stay: "{name} har bedt om å bo på «{title}».", move_in: "{name} har bedt om å flytte inn i «{title}»." },
    date: "Dato: {date}", guests: "Gjester: {guests}", noDate: "ikke oppgitt", requestButton: "Bekreft eller avslå",
    someone: "Noen", home: "boligen din", why: "Du får denne e-posten fordi du har en Zouza-konto.", settings: "Slå av disse varslene",
  },
  fi: {
    messageSubject: "Uusi viesti: {title}", messageBody: "Sinulle on uusi viesti kohteesta ”{title}”.", messageButton: "Lue ja vastaa",
    requestSubject: { viewing: "Näyttöpyyntö: {title}", stay: "Majoittumispyyntö: {title}", move_in: "Muuttopyyntö: {title}" },
    requestBody: { viewing: "{name} pyysi näyttöä kohteeseen ”{title}”.", stay: "{name} pyysi saada majoittua kohteeseen ”{title}”.", move_in: "{name} pyysi saada muuttaa kohteeseen ”{title}”." },
    date: "Päivämäärä: {date}", guests: "Henkilöitä: {guests}", noDate: "ei ilmoitettu", requestButton: "Vahvista tai hylkää",
    someone: "Joku", home: "kotisi", why: "Saat tämän sähköpostin, koska sinulla on Zouza-tili.", settings: "Poista nämä ilmoitukset käytöstä",
  },
  cs: {
    messageSubject: "Nová zpráva: {title}", messageBody: "Máte novou zprávu k „{title}“.", messageButton: "Přečíst a odpovědět",
    requestSubject: { viewing: "Žádost o prohlídku: {title}", stay: "Žádost o pobyt: {title}", move_in: "Žádost o nastěhování: {title}" },
    requestBody: { viewing: "{name} žádá o prohlídku „{title}“.", stay: "{name} žádá o pobyt v „{title}“.", move_in: "{name} žádá o nastěhování do „{title}“." },
    date: "Datum: {date}", guests: "Počet hostů: {guests}", noDate: "neuvedeno", requestButton: "Potvrdit nebo odmítnout",
    someone: "Někdo", home: "vaše nemovitost", why: "Tento e-mail dostáváte, protože máte účet Zouza.", settings: "Vypnout tato upozornění",
  },
  ro: {
    messageSubject: "Mesaj nou despre {title}", messageBody: "Ai un mesaj nou despre „{title}”.", messageButton: "Citește și răspunde",
    requestSubject: { viewing: "Cerere de vizionare pentru {title}", stay: "Cerere de ședere pentru {title}", move_in: "Cerere de mutare pentru {title}" },
    requestBody: { viewing: "{name} a cerut să vizioneze „{title}”.", stay: "{name} a cerut să stea la „{title}”.", move_in: "{name} a cerut să se mute în „{title}”." },
    date: "Data: {date}", guests: "Persoane: {guests}", noDate: "nespecificată", requestButton: "Confirmă sau refuză",
    someone: "Cineva", home: "locuința ta", why: "Primești acest e-mail pentru că ai un cont Zouza.", settings: "Dezactivează aceste alerte",
  },
  el: {
    messageSubject: "Νέο μήνυμα για την αγγελία {title}", messageBody: "Έχετε νέο μήνυμα για την αγγελία «{title}».", messageButton: "Διαβάστε και απαντήστε",
    requestSubject: { viewing: "Αίτημα επίσκεψης για {title}", stay: "Αίτημα διαμονής για {title}", move_in: "Αίτημα εγκατάστασης για {title}" },
    requestBody: { viewing: "Αίτημα επίσκεψης στο «{title}» από: {name}.", stay: "Αίτημα διαμονής στο «{title}» από: {name}.", move_in: "Αίτημα εγκατάστασης στο «{title}» από: {name}." },
    date: "Ημερομηνία: {date}", guests: "Άτομα: {guests}", noDate: "δεν δόθηκε", requestButton: "Επιβεβαίωση ή απόρριψη",
    someone: "Κάποιος", home: "το σπίτι σας", why: "Λαμβάνετε αυτό το email επειδή έχετε λογαριασμό στο Zouza.", settings: "Απενεργοποίηση ειδοποιήσεων",
  },
  ru: {
    messageSubject: "Новое сообщение: {title}", messageBody: "У вас новое сообщение об объекте «{title}».", messageButton: "Прочитать и ответить",
    requestSubject: { viewing: "Запрос на просмотр: {title}", stay: "Запрос на проживание: {title}", move_in: "Запрос на заселение: {title}" },
    requestBody: { viewing: "{name} просит о просмотре объекта «{title}».", stay: "{name} просит о проживании в объекте «{title}».", move_in: "{name} просит о заселении в объект «{title}»." },
    date: "Дата: {date}", guests: "Гостей: {guests}", noDate: "не указана", requestButton: "Подтвердить или отклонить",
    someone: "Пользователь", home: "ваше жильё", why: "Вы получили это письмо, потому что у вас есть аккаунт Zouza.", settings: "Отключить эти уведомления",
  },
  uk: {
    messageSubject: "Нове повідомлення: {title}", messageBody: "У вас нове повідомлення щодо об'єкта «{title}».", messageButton: "Прочитати й відповісти",
    requestSubject: { viewing: "Запит на перегляд: {title}", stay: "Запит на проживання: {title}", move_in: "Запит на заселення: {title}" },
    requestBody: { viewing: "{name} просить про перегляд об'єкта «{title}».", stay: "{name} просить про проживання в об'єкті «{title}».", move_in: "{name} просить про заселення в об'єкт «{title}»." },
    date: "Дата: {date}", guests: "Гостей: {guests}", noDate: "не вказано", requestButton: "Підтвердити або відхилити",
    someone: "Користувач", home: "ваше житло", why: "Ви отримали цей лист, бо маєте акаунт Zouza.", settings: "Вимкнути ці сповіщення",
  },
  tr: {
    messageSubject: "Yeni mesaj: {title}", messageBody: "\"{title}\" ile ilgili yeni bir mesajınız var.", messageButton: "Oku ve yanıtla",
    requestSubject: { viewing: "Gösterim talebi: {title}", stay: "Konaklama talebi: {title}", move_in: "Taşınma talebi: {title}" },
    requestBody: { viewing: "{name}, \"{title}\" için gösterim talep etti.", stay: "{name}, \"{title}\" için konaklama talep etti.", move_in: "{name}, \"{title}\" için taşınma talebinde bulundu." },
    date: "Tarih: {date}", guests: "Kişi sayısı: {guests}", noDate: "belirtilmedi", requestButton: "Onayla veya reddet",
    someone: "Biri", home: "eviniz", why: "Zouza hesabınız olduğu için bu e-postayı alıyorsunuz.", settings: "Bu bildirimleri kapat",
  },
  ar: {
    dir: "rtl", messageSubject: "رسالة جديدة بخصوص {title}", messageBody: "لديك رسالة جديدة بخصوص \"{title}\".", messageButton: "اقرأ ورُدّ",
    requestSubject: { viewing: "طلب معاينة لـ {title}", stay: "طلب إقامة في {title}", move_in: "طلب انتقال إلى {title}" },
    requestBody: { viewing: "طلب {name} معاينة \"{title}\".", stay: "طلب {name} الإقامة في \"{title}\".", move_in: "طلب {name} الانتقال إلى \"{title}\"." },
    date: "التاريخ: {date}", guests: "الضيوف: {guests}", noDate: "غير محدد", requestButton: "تأكيد أو رفض",
    someone: "أحدهم", home: "منزلك", why: "تصلك هذه الرسالة لأن لديك حسابًا في Zouza.", settings: "إيقاف هذه التنبيهات",
  },
  fa: {
    dir: "rtl", messageSubject: "پیام جدید درباره {title}", messageBody: "پیام جدیدی درباره «{title}» دارید.", messageButton: "خواندن و پاسخ",
    requestSubject: { viewing: "درخواست بازدید برای {title}", stay: "درخواست اقامت برای {title}", move_in: "درخواست اسباب‌کشی برای {title}" },
    requestBody: { viewing: "{name} درخواست بازدید از «{title}» داده است.", stay: "{name} درخواست اقامت در «{title}» داده است.", move_in: "{name} درخواست نقل مکان به «{title}» داده است." },
    date: "تاریخ: {date}", guests: "مهمانان: {guests}", noDate: "اعلام نشده", requestButton: "تأیید یا رد",
    someone: "یک نفر", home: "خانه شما", why: "این ایمیل را دریافت می‌کنید چون حساب Zouza دارید.", settings: "خاموش کردن این هشدارها",
  },
  hi: {
    messageSubject: "{title} के बारे में नया संदेश", messageBody: "आपको \"{title}\" के बारे में नया संदेश मिला है।", messageButton: "पढ़ें और जवाब दें",
    requestSubject: { viewing: "{title} देखने का अनुरोध", stay: "{title} में ठहरने का अनुरोध", move_in: "{title} में रहने आने का अनुरोध" },
    requestBody: { viewing: "{name} ने \"{title}\" देखने का अनुरोध किया है।", stay: "{name} ने \"{title}\" में ठहरने का अनुरोध किया है।", move_in: "{name} ने \"{title}\" में रहने आने का अनुरोध किया है।" },
    date: "तारीख: {date}", guests: "मेहमान: {guests}", noDate: "नहीं बताई गई", requestButton: "पुष्टि या अस्वीकार करें",
    someone: "किसी", home: "आपका घर", why: "आपको यह ईमेल इसलिए मिला है क्योंकि आपका Zouza खाता है।", settings: "ये सूचनाएँ बंद करें",
  },
  zh: {
    messageSubject: "关于 {title} 的新消息", messageBody: "您有一条关于“{title}”的新消息。", messageButton: "查看并回复",
    requestSubject: { viewing: "{title} 的看房请求", stay: "{title} 的短住请求", move_in: "{title} 的入住请求" },
    requestBody: { viewing: "{name} 请求查看“{title}”。", stay: "{name} 请求短住“{title}”。", move_in: "{name} 请求入住“{title}”。" },
    date: "日期：{date}", guests: "人数：{guests}", noDate: "未提供", requestButton: "确认或拒绝",
    someone: "有人", home: "您的房子", why: "您收到此邮件是因为您拥有 Zouza 账户。", settings: "关闭此类提醒",
  },
  ja: {
    messageSubject: "{title}に関する新着メッセージ", messageBody: "「{title}」に関する新しいメッセージがあります。", messageButton: "読んで返信",
    requestSubject: { viewing: "{title}の内見リクエスト", stay: "{title}の滞在リクエスト", move_in: "{title}の入居リクエスト" },
    requestBody: { viewing: "{name}さんが「{title}」の内見を希望しています。", stay: "{name}さんが「{title}」への滞在を希望しています。", move_in: "{name}さんが「{title}」への入居を希望しています。" },
    date: "日付：{date}", guests: "人数：{guests}", noDate: "指定なし", requestButton: "承諾または辞退",
    someone: "利用者", home: "あなたの物件", why: "このメールは Zouza アカウントをお持ちの方にお送りしています。", settings: "この通知をオフにする",
  },
  ko: {
    messageSubject: "{title}에 대한 새 메시지", messageBody: "\"{title}\"에 대한 새 메시지가 있습니다.", messageButton: "읽고 답장하기",
    requestSubject: { viewing: "{title} 방문 요청", stay: "{title} 숙박 요청", move_in: "{title} 입주 요청" },
    requestBody: { viewing: "{name}님이 \"{title}\" 방문을 요청했습니다.", stay: "{name}님이 \"{title}\" 숙박을 요청했습니다.", move_in: "{name}님이 \"{title}\" 입주를 요청했습니다." },
    date: "날짜: {date}", guests: "인원: {guests}", noDate: "지정 안 함", requestButton: "수락 또는 거절",
    someone: "누군가", home: "회원님의 집", why: "Zouza 계정이 있어 이 이메일을 받으셨습니다.", settings: "이 알림 끄기",
  },
};

export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The same message as plain text and as simple HTML: no images, no tracking, links to our own site. */
export function layout(words: Words, locale: string, lines: string[], button: string, link: string, settings: string) {
  return {
    text: `${lines.join("\n")}\n\n${button}:\n${link}\n\n--\n${words.why}\n${words.settings}: ${settings}\n`,
    html: `<!doctype html><html lang="${locale}" dir="${words.dir ?? "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#fffbf9;font-family:Arial,Helvetica,sans-serif;color:#2a1712"><div style="max-width:520px;margin:0 auto;padding:32px 20px"><p style="margin:0 0 20px;font-size:18px;font-weight:bold">Zouza</p>${lines.map((l) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5">${esc(l)}</p>`).join("")}<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;background:#bf3013;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${esc(button)}</a></p><p style="margin:32px 0 0;font-size:13px;line-height:1.5;color:#735c55">${esc(words.why)}<br><a href="${esc(settings)}" style="color:#735c55">${esc(words.settings)}</a></p></div></body></html>`,
  };
}
