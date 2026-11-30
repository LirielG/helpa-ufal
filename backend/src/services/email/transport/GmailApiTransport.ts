import MailComposer from "nodemailer/lib/mail-composer/index.js";
import { DEVELOPMENT_DEFAULT_FROM } from "@/services/email/transport/defaults.js";
import type {
  EmailMessage,
  IEmailTransport,
} from "@/services/email/transport/IEmailTransport.js";

type Props = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  from?: string;
};

type AccessToken = {
  value: string;
  expiresAt: number;
};

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
// Same budget as the SMTP socketTimeout: a stalled request must not hold the
// caller indefinitely.
const REQUEST_TIMEOUT_MS = 20_000;
// Renewing a minute early keeps a token from expiring mid-request.
const TOKEN_EXPIRY_MARGIN_MS = 60_000;

// Sends through the Gmail API over HTTPS instead of SMTP, for hosts that block
// outbound SMTP ports. App Passwords only work with SMTP/IMAP, so this
// authenticates with an OAuth2 refresh token scoped to gmail.send.
class GmailApiTransport implements IEmailTransport {
  private _clientId: string;
  private _clientSecret: string;
  private _refreshToken: string;
  private _from: string;
  private _token: AccessToken | null = null;
  private _pendingToken: Promise<string> | null = null;

  constructor(props: Props) {
    this._clientId = props.clientId;
    this._clientSecret = props.clientSecret;
    this._refreshToken = props.refreshToken;
    this._from = props.from ?? DEVELOPMENT_DEFAULT_FROM;
  }

  public async send(message: EmailMessage): Promise<void> {
    const [accessToken, raw] = await Promise.all([
      this._getAccessToken(),
      this._buildRaw(message),
    ]);

    const response = await fetch(SEND_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      // The token may have been revoked before its expiry; the next send
      // fetches a new one instead of reusing it.
      if (response.status === 401) this._token = null;
      const body = await response.text();
      throw new Error(`Gmail API responded ${response.status}: ${body}`);
    }
  }

  private async _buildRaw(message: EmailMessage): Promise<string> {
    const mime = await new MailComposer({ ...message, from: this._from })
      .compile()
      .build();
    return mime.toString("base64url");
  }

  private async _getAccessToken(): Promise<string> {
    if (this._token !== null && this._token.expiresAt > Date.now()) {
      return this._token.value;
    }
    // Concurrent sends share one pending refresh instead of each asking for
    // a token.
    this._pendingToken ??= this._requestAccessToken().finally(() => {
      this._pendingToken = null;
    });
    return this._pendingToken;
  }

  private async _requestAccessToken(): Promise<string> {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: this._clientId,
        client_secret: this._clientSecret,
        refresh_token: this._refreshToken,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `Google OAuth token request responded ${response.status}: ${body}`,
      );
    }

    const { access_token: value, expires_in: expiresIn } =
      (await response.json()) as { access_token: string; expires_in: number };
    this._token = {
      value,
      expiresAt: Date.now() + expiresIn * 1000 - TOKEN_EXPIRY_MARGIN_MS,
    };
    return value;
  }
}

export default GmailApiTransport;
