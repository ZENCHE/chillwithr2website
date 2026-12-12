import { EmailMessage } from 'cloudflare:email';
import { handle, type Env } from './handler.ts';

interface SendEmailBinding {
  send(message: EmailMessage): Promise<void>;
}

const deps = {
  async sendEmail(env: Env, from: string, to: string, raw: string): Promise<void> {
    await (env.SEND_EMAIL as SendEmailBinding).send(new EmailMessage(from, to, raw));
  },
};

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env, deps);
  },
};
