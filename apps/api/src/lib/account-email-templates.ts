import {
  ACCOUNT_EXPORT_ID_PATTERN,
  renderEmailTemplate,
  type EmailTemplateSet,
} from '@relay/contract';

/**
 * Verify, reset and invite emails (REQ-728 part two, D-2058). The text and HTML come from the
 * email template files with the console's brand (D-3080), which escape every value in the
 * HTML; nothing a person typed reaches the subject except an org name, flattened to one line.
 */
export type AccountEmail =
  | {
      readonly template: 'verify_email';
      readonly token: string;
      readonly displayName: string | null;
    }
  | { readonly template: 'reset_password'; readonly token: string }
  | {
      readonly template: 'invite';
      readonly token: string;
      readonly orgName: string;
      /** The inviter's display name, never their email (contract `OrgInvite.invited_by`). */
      readonly invitedBy: string;
      readonly role: string;
    }
  | {
      /** An export of the person's data is ready (REQ-726 part three); the link needs a session. */
      readonly template: 'data_export';
      readonly exportId: string;
      readonly expiresAt: Date;
    };

export interface RenderedEmail {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

export interface RenderOptions {
  /** RELAY_PUBLIC_URL, without a trailing slash. */
  readonly publicUrl: string;
  /** The product name in the subject and greeting, such as "Relay". */
  readonly product: string;
  /** The email templates and the brand, loaded once by the composition root (D-3080). */
  readonly templates: EmailTemplateSet;
}

// One line, no control characters, so a name can't add a header or fake a second paragraph.
// eslint-disable-next-line no-control-regex -- control characters are what this removes
const CONTROLS = /[\u0000-\u001f\u007f\u2028\u2029]+/g;
const line = (s: string, max: number): string => s.replace(CONTROLS, ' ').trim().slice(0, max);
// A token is base64url plus an optional `rly_inv_`; anything else never makes it into a link.
const TOKEN = /^(?:rly_inv_)?[A-Za-z0-9_-]{43}$/;

function consoleUrl(opts: RenderOptions, route: string): string {
  const base = new URL(opts.publicUrl);
  if (base.protocol !== 'https:' && base.hostname !== 'localhost' && base.hostname !== '127.0.0.1')
    throw new Error('account email links need an https RELAY_PUBLIC_URL');
  return `${opts.publicUrl.replace(/\/+$/, '')}/console/#/${route}`;
}

function link(opts: RenderOptions, path: string, token: string): string {
  if (!TOKEN.test(token)) throw new Error('account email token is not a minted token');
  return consoleUrl(opts, path.replace('{token}', token));
}

export function renderAccountEmail(email: AccountEmail, opts: RenderOptions): RenderedEmail {
  const product = line(opts.product, 60);
  const render = (name: string, values: Record<string, string>) =>
    renderEmailTemplate(opts.templates, name, values, product);
  switch (email.template) {
    case 'verify_email': {
      const url = link(opts, 'verify?token={token}', email.token);
      const name = email.displayName === null ? '' : line(email.displayName, 120);
      return {
        subject: `Confirm your email for ${product}`,
        ...render('verify-email', {
          greeting: name === '' ? 'Hi,' : `Hi ${name},`,
          action_url: url,
        }),
      };
    }
    case 'reset_password': {
      const url = link(opts, 'reset?token={token}', email.token);
      return {
        subject: `Reset your ${product} password`,
        ...render('reset-password', { action_url: url }),
      };
    }
    case 'invite': {
      const url = link(opts, 'invite/{token}', email.token);
      const org = line(email.orgName, 80);
      return {
        subject: `You're invited to ${org} on ${product}`,
        ...render('invite', {
          invited_by: line(email.invitedBy, 120),
          org_name: org,
          role: line(email.role, 40),
          action_url: url,
        }),
      };
    }
    case 'data_export': {
      if (!ACCOUNT_EXPORT_ID_PATTERN.test(email.exportId))
        throw new Error('account email export id is not a minted id');
      const url = consoleUrl(opts, `settings/account?export=${email.exportId}`);
      const until = email.expiresAt.toISOString().slice(0, 10);
      return {
        subject: `Your ${product} data export is ready`,
        ...render('data-export', { until, action_url: url }),
      };
    }
  }
}
