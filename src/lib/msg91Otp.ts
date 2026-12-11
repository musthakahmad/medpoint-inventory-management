// The vendor core is copied unchanged from otp-widget-builder v2.0.0.
// @ts-ignore The upstream file is framework-neutral JavaScript without bundled typings.
import { createOtpWidgetCore } from './msg91-otp-core.js';

export interface Msg91ResendOption { channel: string; name: string }
export interface Msg91OtpState {
  phase: 'idle' | 'loading' | 'load-error' | 'truecaller' | 'identifier' | 'code' | 'verified' | 'closed' | string;
  busy: boolean;
  settings: null | {
    showMobile: boolean; showEmail: boolean; defaultMethod: 'mobile' | 'email'; otpLength: number;
    isMagicLink: boolean; retryTime: number; retryCount: number; truecallerEnabled: boolean;
    defaultCountry: string; uiAllowed: boolean;
  };
  error: string | null;
  warnings: string[];
  identifier: string;
  requestId: string | null;
  captcha: { provider: string; mode: string | null; ready: boolean; awaitingUser: boolean; visible?: boolean };
  truecaller: { status: string };
  resend: { secondsLeft: number; options: Msg91ResendOption[]; used: number; hidden: boolean };
  verifyLocked: boolean;
}

export interface Msg91OtpCore {
  load(): Promise<Msg91OtpState>;
  send(identifier: string): Promise<{ sent: boolean; verified?: boolean; reason?: string }>;
  verify(otp: string): Promise<{ verified: boolean; reason?: string }>;
  retry(channel?: string | null): Promise<{ resent: boolean; reason?: string }>;
  close(): void;
  destroy(): void;
  getState(): Msg91OtpState;
  getWidgetData(): Record<string, unknown> | null;
}

export function createMsg91OtpCore(options: Record<string, unknown>): Msg91OtpCore {
  return createOtpWidgetCore(options) as Msg91OtpCore;
}
