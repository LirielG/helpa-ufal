import type {
  EmailMessage,
  IEmailTransport,
} from "@/services/email/transport/IEmailTransport.js";
import { DEVELOPMENT_DEFAULT_FROM } from "@/services/email/transport/defaults.js";
import { parseMailbox, type Mailbox } from "@/utils/mailbox.js";

type Props = {
  apiKey: string;
  from?: string;
};

const SEND_URL = "https://api.brevo.com/v3/smtp/email";
// Same budget as the SMTP socketTimeout: a stalled request must not hold the
// caller indefinitely.
const REQUEST_TIMEOUT_MS = 20_000;

// Sends through Brevo's HTTPS API instead of SMTP, for hosts that block
// outbound SMTP ports but allow port 443.
class BrevoApiTransport implements IEmailTransport {
  private _apiKey: string;
  private _sender: Mailbox;

  constructor(props: Props) {
    const from = props.from ?? DEVELOPMENT_DEFAULT_FROM;
    const sender = parseMailbox(from);
    if (sender === null) {
      throw new Error(`MAIL_FROM is not a valid sender: ${from}`);
    }

    this._apiKey = props.apiKey;
    this._sender = sender;
  }

  public async send(message: EmailMessage): Promise<void> {
    const response = await fetch(SEND_URL, {
      method: "POST",
      headers: {
        "api-key": this._apiKey,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: this._sender,
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Brevo API responded ${response.status}: ${body}`);
    }
  }
}

export default BrevoApiTransport;
