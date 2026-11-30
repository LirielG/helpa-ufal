import type { Request, Response } from "express";
import AuthService from "@/services/auth/AuthService.js";
import type { IAuthService } from "@/services/auth/IAuthService.js";
import type { IAuthController } from "@/controllers/auth/IAuthController.js";
import {
  ForgotPasswordSchema,
  LoginSchema,
  RegisterSchema,
  ResendVerificationEmailSchema,
  ResetPasswordSchema,
  VerifyEmailSchema,
  VerifyResetCodeSchema,
} from "@/schemas/auth/AuthSchemas.js";
import { authCookieMaxAge, authCookieOptions } from "@/config/auth-cookie.js";

type Props = {
  authService?: IAuthService;
};

class AuthController implements IAuthController {
  private _authService: IAuthService;

  constructor(props?: Props) {
    this._authService = props?.authService ?? new AuthService();
  }

  public async login(req: Request, res: Response): Promise<void> {
    const data = LoginSchema.parse(req.body);
    const result = await this._authService.login(data);

    // maxAge is applied only on write; the base object (no maxAge/expires) is
    // the same one passed to clearCookie — the two can no longer diverge.
    res.cookie("token", result.token, {
      ...authCookieOptions,
      maxAge: authCookieMaxAge,
    });

    res.status(200).json({ user: result.user });
  }

  public async register(req: Request, res: Response): Promise<void> {
    const data = RegisterSchema.parse(req.body);
    const user = await this._authService.register(data);

    res.status(201).json(user);
  }

  public async logout(req: Request, res: Response): Promise<void> {
    res.clearCookie("token", authCookieOptions);

    res.status(204).send();
  }

  public async forgotPassword(req: Request, res: Response): Promise<void> {
    const data = ForgotPasswordSchema.parse(req.body);
    await this._authService.requestPasswordReset(data);

    res.status(204).send();
  }

  public async verifyResetCode(req: Request, res: Response): Promise<void> {
    const data = VerifyResetCodeSchema.parse(req.body);
    await this._authService.verifyResetCode(data);

    res.status(204).send();
  }

  public async resetPassword(req: Request, res: Response): Promise<void> {
    const data = ResetPasswordSchema.parse(req.body);
    await this._authService.resetPassword(data);

    res.status(204).send();
  }

  public async verifyEmail(req: Request, res: Response): Promise<void> {
    const data = VerifyEmailSchema.parse(req.body);
    await this._authService.verifyEmail(data);

    res.status(204).send();
  }

  public async resendVerificationEmail(
    req: Request,
    res: Response,
  ): Promise<void> {
    const data = ResendVerificationEmailSchema.parse(req.body);
    await this._authService.resendVerificationEmail(data);

    res.status(204).send();
  }
}

export default AuthController;
