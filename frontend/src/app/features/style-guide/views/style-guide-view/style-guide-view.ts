import { Component, signal } from '@angular/core';
import { APP_BRAND } from '../../../../core/constants/branding';
import { BREAKPOINTS } from '../../../../core/constants/breakpoints';
import { AccountCard } from '../../../../shared/components/account-card/account-card';
import {
  AccountStatusBadge,
  type AccountStatus,
} from '../../../../shared/components/account-status-badge/account-status-badge';
import { BrandLogo } from '../../../../shared/components/brand-logo/brand-logo';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { FormError } from '../../../../shared/components/form-error/form-error';
import { SuccessMessage } from '../../../../shared/components/success-message/success-message';

interface Swatch {
  name: string;
  token: string;
  hex: string;
  usage: string;
  darkText?: boolean;
}

/**
 * Living style guide at /style-guide. Shows every design-system element so the
 * team can review it in the browser. Developer reference only — not linked from
 * the customer-facing navigation.
 */
@Component({
  selector: 'app-style-guide-view',
  standalone: true,
  imports: [AccountCard, AccountStatusBadge, BrandLogo, ErrorMessage, FormError, SuccessMessage],
  templateUrl: './style-guide-view.html',
  styleUrl: './style-guide-view.css',
})
export class StyleGuideView {
  protected readonly brand = APP_BRAND;
  protected readonly breakpoints = BREAKPOINTS;

  protected readonly brandSwatches: Swatch[] = [
    {
      name: 'Primary',
      token: '--color-primary',
      hex: '#142D4E',
      usage: 'Sidebar, primary buttons',
    },
    {
      name: 'Secondary',
      token: '--color-secondary',
      hex: '#2563EB',
      usage: 'Links, focus ring, info',
    },
    {
      name: 'Accent',
      token: '--color-accent',
      hex: '#C5A059',
      usage: 'Decoration only, never text on white',
      darkText: true,
    },
  ];

  protected readonly stateSwatches: Swatch[] = [
    { name: 'Success', token: '--color-success', hex: '#15803D', usage: 'Approved, completed' },
    {
      name: 'Warning',
      token: '--color-warning',
      hex: '#D97706',
      usage: 'Pending — icons and borders only',
      darkText: true,
    },
    { name: 'Error', token: '--color-error', hex: '#DC2626', usage: 'Denied, failed, destructive' },
    { name: 'Info', token: '--color-info', hex: '#2563EB', usage: 'Neutral notices' },
  ];

  protected readonly neutralSwatches: Swatch[] = [
    { name: 'Text', token: '--color-text', hex: '#0F172A', usage: 'Body text' },
    { name: 'Text muted', token: '--color-text-muted', hex: '#475569', usage: 'Secondary text' },
    {
      name: 'Border',
      token: '--color-border',
      hex: '#CBD5E1',
      usage: 'Dividers, card outlines',
      darkText: true,
    },
    {
      name: 'Background',
      token: '--color-bg',
      hex: '#F4F6FA',
      usage: 'Page background',
      darkText: true,
    },
  ];

  protected readonly statuses: AccountStatus[] = [
    'APPROVED',
    'PENDING',
    'DENIED',
    'CANCELLED',
    'UNKNOWN',
  ];

  protected readonly sampleAccounts = [
    {
      id: '1001',
      type: 'INDIVIDUAL' as const,
      status: 'APPROVED' as const,
      balanceText: '$125.00',
    },
    { id: '1002', type: 'JOINT' as const, status: 'PENDING' as const, balanceText: '$0.00' },
    { id: '1003', type: 'INDIVIDUAL' as const, status: 'DENIED' as const, balanceText: '$0.00' },
  ];

  protected readonly spacing = ['1', '2', '3', '4', '6', '8', '12'];

  protected readonly showSuccess = signal(true);
  protected readonly showError = signal(true);
}
