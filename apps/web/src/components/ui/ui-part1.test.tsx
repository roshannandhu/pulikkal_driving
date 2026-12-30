import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { Inbox, IndianRupee, Plus } from 'lucide-react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MotionProvider } from '../motion/MotionProvider';
import { Avatar, getInitials } from './Avatar';
import { Badge } from './Badge';
import { formatDuesFlagBadge, STAGE_BADGE } from './badge-tones';
import { Button, ButtonGroup, type ButtonSize, type ButtonVariant } from './Button';
import { Card, CardBody } from './Card';
import { Checkbox } from './Checkbox';
import { DateField } from './DateField';
import { EmptyState } from './EmptyState';
import { ComponentsGalleryPage } from './gallery.page';
import { IconButton } from './IconButton';
import { Input } from './Input';
import { LPlate } from './LPlate';
import { MoneyField } from './MoneyField';
import { PhoneField } from './PhoneField';
import { SegmentedControl } from './SegmentedControl';
import { Select } from './Select';
import { Skeleton } from './Skeleton';
import { StatCard } from './StatCard';
import { Switch } from './Switch';
import { Textarea } from './Textarea';

beforeAll(() => {
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }
});

afterEach(() => {
  vi.useRealTimers();
});

function renderWithMotion(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <MotionProvider>{ui}</MotionProvider>
    </MemoryRouter>,
  );
}

describe('CMP-Button and CMP-IconButton', () => {
  const variants: ButtonVariant[] = [
    'primary',
    'dark',
    'secondary',
    'ghost',
    'danger-outline',
    'whatsapp',
  ];
  const sizes: ButtonSize[] = ['sm', 'md', 'lg'];

  it('renders all 6 variants and 3 sizes', () => {
    renderWithMotion(
      <div>
        {variants.map((variant) =>
          sizes.map((size) => (
            <Button key={`${variant}-${size}`} variant={variant} size={size}>
              {variant}-{size}
            </Button>
          )),
        )}
      </div>,
    );
    for (const variant of variants) {
      for (const size of sizes) {
        expect(screen.getByRole('button', { name: `${variant}-${size}` })).toBeInTheDocument();
      }
    }
  });

  it('marks disabled buttons and blocks clicks', () => {
    const onClick = vi.fn();
    renderWithMotion(
      <Button disabled title="Not allowed" onClick={onClick}>
        Save
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    expect(btn).toHaveAttribute('title', 'Not allowed');
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('ignores second clicks while loading and disables sibling buttons in ButtonGroup', () => {
    const onSave = vi.fn();
    const onBack = vi.fn();
    renderWithMotion(
      <ButtonGroup>
        <Button variant="secondary" onClick={onBack}>
          Go back
        </Button>
        <Button variant="primary" loading onClick={onSave}>
          Save payment
        </Button>
      </ButtonGroup>,
    );
    const save = screen.getByRole('button', { name: 'Save payment' });
    const back = screen.getByRole('button', { name: 'Go back' });
    expect(save).toHaveAttribute('aria-busy', 'true');
    expect(save.querySelector('[data-spinner="true"]')).toBeInTheDocument();
    expect(back).toBeDisabled();
    fireEvent.click(save);
    fireEvent.click(back);
    expect(onSave).not.toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('shows SuccessCheck for 800 ms then clears', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const { container } = renderWithMotion(
      <Button variant="dark" success onSuccessComplete={onDone}>
        +1 class
      </Button>,
    );
    expect(container.querySelector('[data-motion="M-success-check"]')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(799);
    });
    expect(container.querySelector('[data-motion="M-success-check"]')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(container.querySelector('[data-motion="M-success-check"]')).not.toBeInTheDocument();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('always gives IconButton both aria-label and title', () => {
    renderWithMotion(
      <IconButton aria-label="Edit student" icon={<Plus />} />,
    );
    const btn = screen.getByRole('button', { name: 'Edit student' });
    expect(btn).toHaveAttribute('aria-label', 'Edit student');
    expect(btn).toHaveAttribute('title', 'Edit student');
  });
});

describe('Fields and controls (T-UI-09, T-UI-11)', () => {
  it('links Input error text via aria-describedby and sets aria-invalid / aria-required', () => {
    renderWithMotion(
      <Input
        label="Student name"
        required
        error="Enter the student's full name."
      />,
    );
    const input = screen.getByLabelText(/Student name/);
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const errorId = input.getAttribute('aria-describedby');
    expect(errorId).toBeTruthy();
    const errorEl = document.getElementById(errorId!);
    expect(errorEl).toHaveAttribute('role', 'alert');
    expect(errorEl).toHaveTextContent("Enter the student's full name.");
  });

  it('converts MoneyField rupees to integer paise via toPaise and formats with Indian grouping on blur', () => {
    const onChange = vi.fn();
    renderWithMotion(
      <MoneyField
        label="Amount"
        value={null}
        onChange={onChange}
        balancePaise={1000000}
        showFullBalanceChip
        showHalfBalanceChip
      />,
    );
    const input = screen.getByLabelText('Amount');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '5000' } });
    expect(onChange).toHaveBeenLastCalledWith(500000);
    fireEvent.blur(input);
    expect(input).toHaveValue('5,000');

    fireEvent.click(screen.getByRole('button', { name: 'Full balance' }));
    expect(onChange).toHaveBeenLastCalledWith(1000000);
    fireEvent.click(screen.getByRole('button', { name: 'Half of balance' }));
    expect(onChange).toHaveBeenLastCalledWith(500000);
  });

  it('cleans and formats PhoneField on blur (BR-STU-03)', () => {
    const onChange = vi.fn();
    renderWithMotion(
      <PhoneField label="WhatsApp" value="" onChange={onChange} />,
    );
    const input = screen.getByLabelText('WhatsApp');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '+91 98470-55000' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenLastCalledWith('9847055000');
    expect(input).toHaveValue('98470 55000');
  });

  it('supports DateField month variant as two selects emitting YYYY-MM', () => {
    const onChange = vi.fn();
    renderWithMotion(
      <DateField label="Month" variant="month" value="2026-12" onChange={onChange} />,
    );
    fireEvent.change(screen.getByLabelText('Month month'), { target: { value: '05' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-05');
    fireEvent.change(screen.getByLabelText('Month year'), { target: { value: '2025' } });
    expect(onChange).toHaveBeenLastCalledWith('2025-12');
  });

  it('supports Select search variant with selection and Escape close', () => {
    const onChange = vi.fn();
    renderWithMotion(
      <Select
        variant="search"
        label="Student"
        value=""
        onChange={onChange}
        options={[
          { value: 'a01', label: 'Ameer Khan', description: 'PLK-001' },
          { value: 'a02', label: 'Ananya Menon', description: 'PLK-002' },
        ]}
      />,
    );
    const trigger = screen.getByRole('combobox', { name: 'Student' });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByText('Ananya Menon'));
    expect(onChange).toHaveBeenCalledWith('a02');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('uses text-text-muted for a native Select showing its placeholder (D-071)', () => {
    renderWithMotion(
      <Select
        label="Branch"
        placeholder="Choose a branch"
        value=""
        onChange={() => undefined}
        options={[{ value: 'pulikkal', label: 'Pulikkal' }]}
      />,
    );
    const select = screen.getByLabelText('Branch');
    expect(select).toHaveClass('text-text-muted');
    expect(select).not.toHaveClass('text-text-subtle');
  });

  it('renders Malayalam Textarea with lang="ml" and character counter', () => {
    renderWithMotion(
      <Textarea
        variant="ml"
        label="Template"
        value="നമസ്കാരം"
        onChange={() => undefined}
        maxLength={1000}
      />,
    );
    const ta = screen.getByLabelText('Template');
    expect(ta).toHaveAttribute('lang', 'ml');
    expect(screen.getByText(/\/ 1,000/)).toBeInTheDocument();
  });

  it('toggles Checkbox, Switch, and SegmentedControl (including unselected start)', () => {
    const onCheck = vi.fn();
    const onSwitch = vi.fn();
    const onSeg = vi.fn();
    renderWithMotion(
      <div>
        <Checkbox label="Accept" checked={false} onCheckedChange={onCheck} />
        <Switch label="Alerts" checked={false} onCheckedChange={onSwitch} stateLabels={['Off', 'On']} />
        <SegmentedControl
          aria-label="Attendance"
          value=""
          onChange={onSeg}
          options={[
            { value: 'present', label: 'Present' },
            { value: 'absent', label: 'Absent' },
          ]}
        />
      </div>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Accept' }));
    expect(onCheck).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole('switch', { name: 'Alerts' }));
    expect(onSwitch).toHaveBeenCalledWith(true);

    const present = screen.getByRole('radio', { name: 'Present' });
    expect(present).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(present);
    expect(onSeg).toHaveBeenCalledWith('present');
  });
});

describe('Display components', () => {
  it('covers all stage enum keys in badge-tones and handles removable chips', () => {
    expect(Object.keys(STAGE_BADGE).sort()).toEqual([
      'enrolled',
      'learners_applied',
      'learners_passed',
      'licence_issued',
      'test_failed',
      'test_passed',
      'test_scheduled',
    ]);
    const onRemove = vi.fn();
    renderWithMotion(
      <Badge variant="chip" tone="info" onRemove={onRemove}>
        LMV
      </Badge>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove LMV' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('renders LPlate labels, Avatar initials, and EmptyState actions', () => {
    const onAdd = vi.fn();
    renderWithMotion(
      <div>
        <LPlate size={20} />
        <LPlate size={20} variant="licence" />
        <Avatar name="Priya Nair" size={32} />
        <EmptyState
          icon={<Inbox />}
          message="No students yet."
          primaryAction={{ label: 'Add student', onClick: onAdd }}
        />
      </div>,
    );
    expect(screen.getByRole('img', { name: 'Learning student' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Licence Only student' })).toBeInTheDocument();
    expect(getInitials('Priya Nair')).toBe('PN');
    expect(screen.getByText('PN')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add student' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('delays Skeleton rendering for 400 ms (D-135)', () => {
    vi.useFakeTimers();
    renderWithMotion(<Skeleton shape="text" />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('handles empty DateField month value safely without malformed YYYY-MM', () => {
    const onChange = vi.fn();
    renderWithMotion(<DateField label="Period" variant="month" value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Period month'), { target: { value: '05' } });
    expect(onChange).toHaveBeenLastCalledWith(`${new Date().getFullYear()}-05`);
  });

  it('converts decimal MoneyField rupees accurately to paise', () => {
    const onChange = vi.fn();
    renderWithMotion(<MoneyField label="Decimal fee" value={null} onChange={onChange} />);
    const input = screen.getByLabelText('Decimal fee');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1523.45' } });
    expect(onChange).toHaveBeenLastCalledWith(152345);
    fireEvent.blur(input);
    expect(input).toHaveValue('1,523.45');
  });

  it('disables IconButton inside ButtonGroup when a sibling Button is loading', () => {
    renderWithMotion(
      <ButtonGroup>
        <IconButton aria-label="Remove item" icon={<Plus />} />
        <Button variant="primary" loading>
          Saving
        </Button>
      </ButtonGroup>,
    );
    expect(screen.getByRole('button', { name: 'Remove item' })).toBeDisabled();
  });

  it('propagates compact padding from Card to CardBody, renders StatCard, and formats dues badge', () => {
    renderWithMotion(
      <div>
        <Card variant="compact">
          <CardBody data-testid="compact-body">Compact content</CardBody>
        </Card>
        <StatCard
          label="Fee income"
          value={5000}
          icon={<IndianRupee />}
          deltaText="10% more"
          deltaTone="positive"
        />
      </div>,
    );
    expect(screen.getByTestId('compact-body').className).toContain('py-[14px]');
    expect(screen.getByText('Fee income')).toBeInTheDocument();
    expect(screen.getByText('10% more')).toBeInTheDocument();
    expect(formatDuesFlagBadge('test_soon', 3)).toEqual({
      label: 'Test in 3 days',
      tone: 'warning',
    });
  });
});

describe('Automated accessibility scan (T-UI-16)', () => {
  it('reports zero serious or critical axe violations on ComponentsGalleryPage', async () => {
    const { container } = renderWithMotion(<ComponentsGalleryPage />);
    const results = await axe.run(container, {
      rules: {
        // jsdom does not compute CSS layout/colour contrast; V-14 contrast pairs are checked separately.
        'color-contrast': { enabled: false },
      },
    });
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    );
    expect(serious).toEqual([]);
    // axe over the whole gallery took more than the 15 s default on the GitHub runner (CI on 2e85177).
  }, 60_000);
});

describe('Static design-system guard', () => {
  it('contains zero raw hex colours, zero literal CSS durations, and only lucide icons in components/ui', () => {
    const uiDir = path.dirname(fileURLToPath(import.meta.url));
    const files = fs
      .readdirSync(uiDir)
      .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.tsx'));

    expect(files.length).toBeGreaterThan(10);

    for (const file of files) {
      const content = fs.readFileSync(path.join(uiDir, file), 'utf8');
      expect(content, `${file} contains raw hex colour`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(content, `${file} contains literal Tailwind duration`).not.toMatch(/\bduration-\d+\b/);
      expect(content, `${file} contains animate-spin`).not.toMatch(/\banimate-spin\b/);
      expect(content, `${file} contains animate-pulse`).not.toMatch(/\banimate-pulse\b/);
      expect(content, `${file} imports forbidden icon lib`).not.toMatch(
        /hugeicons|heroicons|react-icons|@tabler\/icons/i,
      );
    }
  });
});
