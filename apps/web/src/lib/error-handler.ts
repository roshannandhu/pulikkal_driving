import { ApiError, type ConfirmItem } from '@pulikkal/shared';
import { appStatus } from './app-status';
import { toast } from '../components/ui/Toast';

export interface ErrorHandlerContext {
  /** Called for 400 VALIDATION errors with field-level messages. */
  onFieldErrors?: (fields: Record<string, string>) => void;
  /** Called for 409 CONFIRM_REQUIRED soft-rule confirmations. */
  onConfirmRequired?: (items: ConfirmItem[]) => void;
  /** Called for 409/422 rule codes to display inside a dialog above buttons. */
  onRuleError?: (message: string, code: string) => void;
  /** Screen-specific message map for rule codes. */
  ruleMessages?: Record<string, string>;
  /** Navigation helper for BRANCH_FORBIDDEN / BRANCH_REQUIRED redirects. */
  navigate?: (to: string, options?: { replace?: boolean }) => void;
  /** Current user's home path for BRANCH_FORBIDDEN redirects. */
  userHome?: string;
  /** Refetch hook when an action gets NOT_FOUND. */
  onNotFound?: () => void;
}

/**
 * Centralized API error handler implementing every row of docs/09 §2.3.
 */
export function handleApiError(error: unknown, context: ErrorHandlerContext = {}): void {
  if (!(error instanceof ApiError)) {
    appStatus.markOffline();
    return;
  }

  switch (error.code) {
    case 'VALIDATION':
      if (error.fields && Object.keys(error.fields).length > 0 && context.onFieldErrors) {
        context.onFieldErrors(error.fields);
      } else {
        toast.error(error.message);
      }
      return;

    case 'CONFIRM_REQUIRED':
      if (error.confirm && error.confirm.length > 0 && context.onConfirmRequired) {
        context.onConfirmRequired(error.confirm);
      } else {
        toast.error(error.message);
      }
      return;

    case 'UNAUTHENTICATED':
      appStatus.notifyUnauthenticated();
      return;

    case 'FORBIDDEN':
      toast.error('You do not have access to this.');
      return;

    case 'BRANCH_FORBIDDEN':
      if (context.navigate && context.userHome) {
        context.navigate(context.userHome, { replace: true });
      } else {
        toast.error('You do not have access to this branch.');
      }
      return;

    case 'BRANCH_REQUIRED':
      if (context.navigate) {
        context.navigate('/admin', { replace: true });
      } else {
        toast.error(error.message);
      }
      return;

    case 'NOT_FOUND':
      toast.error('This record no longer exists.');
      context.onNotFound?.();
      return;

    case 'IDEMPOTENCY_CONFLICT':
      toast.error('Still saving. Check the list before trying again.');
      return;

    case 'RATE_LIMITED':
      toast.error('Too many attempts. Wait a minute and try again.');
      return;

    case 'SERVICE_LIMIT':
      appStatus.markServiceLimit();
      return;

    case 'INTERNAL':
      toast.error(
        'Something went wrong. Try again.',
        error.requestId ? `Request ID: ${error.requestId}` : undefined,
      );
      return;

    default: {
      if (error.status === 409 || error.status === 422) {
        const message = context.ruleMessages?.[error.code] ?? error.message;
        if (context.onRuleError) {
          context.onRuleError(message, error.code);
        } else {
          toast.error(message);
        }
        return;
      }
      toast.error(error.message || 'Something went wrong. Try again.');
    }
  }
}
