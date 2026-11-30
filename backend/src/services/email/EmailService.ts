import type { IEmailService } from "@/services/email/IEmailService.js";
import type { IEmailTemplate } from "@/services/email/templates/IEmailTemplate.js";
import {
  emailTemplates,
  type EmailTemplateCode,
  type EmailTemplateVars,
} from "@/services/email/templates/index.js";
import { env } from "@/config/env.js";
import BrevoApiTransport from "@/services/email/transport/BrevoApiTransport.js";
import type { IEmailTransport } from "@/services/email/transport/IEmailTransport.js";
import NodemailerTransport from "@/services/email/transport/NodemailerTransport.js";

type Props = {
  transport?: IEmailTransport;
};

function createDefaultTransport(): IEmailTransport {
  if (env.BREVO_API_KEY !== undefined) {
    return new BrevoApiTransport({
      apiKey: env.BREVO_API_KEY,
      from: env.MAIL_FROM,
    });
  }
  return new NodemailerTransport();
}

class EmailService implements IEmailService {
  private _transport: IEmailTransport;

  constructor(props?: Props) {
    this._transport = props?.transport ?? createDefaultTransport();
  }

  // Rejects when delivery fails; callers decide whether to wait or just log.
  public async send<K extends EmailTemplateCode>(
    to: string,
    templateCode: K,
    vars: EmailTemplateVars[K],
  ): Promise<void> {
    // TypeScript cannot correlate the indexed template with K's vars.
    const template = emailTemplates[templateCode] as IEmailTemplate<
      EmailTemplateVars[K]
    >;
    const { subject, text, html } = template.render(vars);

    await this._transport.send({ to, subject, text, html });
  }
}

export default EmailService;
