import type { IEmailTemplate } from "@/services/email/templates/IEmailTemplate.js";
import {
  codeBox,
  layout,
  paragraph,
} from "@/services/email/templates/layout.js";

type EmailVerificationCodeVars = {
  firstName: string;
  // Already formatted as XXXX-XXXX.
  code: string;
};

const SUBJECT = "Confirme seu e-mail no Helpa";
const INTRO =
  "Para começar a usar sua conta no Helpa, confirme seu e-mail com o código " +
  "abaixo. Ele vale por 24 horas.";
const IGNORE = "Se você não criou uma conta no Helpa, ignore este e-mail.";

const emailVerificationCode: IEmailTemplate<EmailVerificationCodeVars> = {
  render({ firstName, code }) {
    const greeting = `Olá, ${firstName}!`;

    return {
      subject: SUBJECT,
      text: `${greeting} ${INTRO}\n\nCódigo: ${code}\n\n${IGNORE}`,
      html: layout({
        title: SUBJECT,
        heading: "Confirme seu e-mail",
        greeting,
        content: paragraph(INTRO) + codeBox(code) + paragraph(IGNORE),
      }),
    };
  },
};

export default emailVerificationCode;
