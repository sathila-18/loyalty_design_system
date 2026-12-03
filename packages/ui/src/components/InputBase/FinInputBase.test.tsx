import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FinIcon } from '../../icons/FinIcon';
import { FinInputBase } from './FinInputBase';

describe('FinInputBase', () => {
  it('is a text input named by its label, even while the label is hidden', () => {
    render(<FinInputBase label="First name" placeholder="Your first name" />);
    const input = screen.getByRole('textbox', { name: 'First name' });
    expect(input).toHaveAttribute('placeholder', 'Your first name');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('always has a placeholder, so the label can show once there is a value', () => {
    render(<FinInputBase label="First name" />);
    expect(screen.getByRole('textbox', { name: 'First name' })).toHaveAttribute('placeholder', ' ');
  });

  it('takes typing and reports changes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FinInputBase label="First name" onChange={onChange} />);
    await user.type(screen.getByRole('textbox'), 'Olivia');
    expect(screen.getByRole('textbox')).toHaveValue('Olivia');
    expect(onChange).toHaveBeenCalledTimes(6);
  });

  it('links the helper text to the input', () => {
    render(<FinInputBase label="Email" helperText="We'll send the receipt here" aria-describedby="other" />);
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription(/We'll send the receipt here/);
    expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toMatch(/^other .+-helper$/);
  });

  it('with an error, is invalid and its helper text is the error tone with the warning icon', () => {
    const { container, rerender } = render(<FinInputBase label="Email" helperText="We'll send the receipt here" />);
    expect(container.querySelector('[translate="no"]')).toBeNull();
    rerender(<FinInputBase label="Email" helperText="Enter a valid email" error />);
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
    expect(container.querySelector('[data-tone="error"]')).toHaveTextContent('Enter a valid email');
    expect(container.querySelector('[data-tone="error"] [translate="no"]')).toHaveTextContent('warning');
    expect(container.querySelector('[data-tone="error"] [translate="no"]')).toHaveAttribute('data-filled');
  });

  it('disabled: the input is disabled and the error look is dropped', () => {
    const { container } = render(<FinInputBase label="Email" helperText="Help" error disabled />);
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(container.firstElementChild).not.toHaveAttribute('data-error');
    expect(container.querySelector('[data-tone="disabled"]')).toBeInTheDocument();
    expect(container.querySelector('[translate="no"]')).toBeNull();
  });

  it('shows the prefix, suffix and accessories', () => {
    render(
      <FinInputBase
        label="Amount"
        prefix="LKR"
        suffix="%"
        leading={<FinIcon name="credit_card" />}
        trailing={<FinIcon name="person" />}
      />,
    );
    expect(screen.getByText('LKR')).toBeInTheDocument();
    expect(screen.getByText('%')).toBeInTheDocument();
    expect(screen.getByText('credit_card')).toBeInTheDocument();
    expect(screen.getByText('person')).toBeInTheDocument();
  });

  it('select shows a down chevron unless another trailing accessory is given', () => {
    const { rerender } = render(<FinInputBase label="Tier" variant="select" />);
    expect(screen.getByText('keyboard_arrow_down')).toBeInTheDocument();
    rerender(<FinInputBase label="Tier" variant="select" trailing={<FinIcon name="search" />} />);
    expect(screen.queryByText('keyboard_arrow_down')).toBeNull();
  });

  it('is large by default; small gives the select chevron and the country arrow a 20 size', () => {
    const { container, rerender } = render(<FinInputBase label="Tier" variant="select" />);
    expect(container.firstElementChild).toHaveAttribute('data-size', 'large');
    expect(screen.getByText('keyboard_arrow_down')).toHaveAttribute('data-size', '24');
    rerender(<FinInputBase label="Tier" variant="select" size="small" />);
    expect(container.firstElementChild).toHaveAttribute('data-size', 'small');
    expect(screen.getByText('keyboard_arrow_down')).toHaveAttribute('data-size', '20');
    rerender(<FinInputBase label="Mobile number" variant="mobile-number" size="small" />);
    expect(screen.getByText('keyboard_arrow_down')).toHaveAttribute('data-size', '20');
  });

  it('mobile number: the country selector comes first and reports the country chosen in its menu', async () => {
    const user = userEvent.setup();
    const onCountryChange = vi.fn();
    render(<FinInputBase label="Mobile number" variant="mobile-number" country="GB" onCountryChange={onCountryChange} />);
    await user.click(screen.getByRole('button', { name: 'Country, United Kingdom' }));
    await user.click(screen.getByRole('option', { name: /France/ }));
    expect(onCountryChange).toHaveBeenCalledWith('FR');
    expect(screen.getByRole('textbox', { name: 'Mobile number' })).toBeInTheDocument();
  });

  it('another control can take the input’s place', () => {
    render(<FinInputBase label="Tier" variant="select" control={<button id="tier" type="button">Gold</button>} filled />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Gold' })).toBeInTheDocument();
  });

  it('gives its ref and other attributes to the input', () => {
    const ref = createRef<HTMLInputElement>();
    render(<FinInputBase ref={ref} label="Email" type="email" name="email" />);
    expect(ref.current).toBe(screen.getByRole('textbox'));
    expect(ref.current).toHaveAttribute('type', 'email');
    expect(ref.current).toHaveAttribute('name', 'email');
  });

  it('with showLabel off, the label still names the input but has no notch', () => {
    const { container } = render(<FinInputBase label="Search" showLabel={false} defaultValue="gold" />);
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
    expect(container.querySelector('legend')).toBeNull();
  });

  it('keeps the border, ring and notch away from screen readers', () => {
    const { container } = render(<FinInputBase label="Email" />);
    for (const fieldset of container.querySelectorAll('fieldset')) expect(fieldset).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('marks a field without a visible label, so its placeholder stays when focused', () => {
    const { rerender } = render(<FinInputBase label="Search" showLabel={false} placeholder="Search" />);
    expect(screen.getByRole('textbox')).toHaveAttribute('data-label-hidden');
    rerender(<FinInputBase label="Email" placeholder="name@email.com" />);
    expect(screen.getByRole('textbox')).not.toHaveAttribute('data-label-hidden');
  });

  describe('a press in the box', () => {
    it('focuses the input from the padding, an icon, the prefix and the suffix', async () => {
      const user = userEvent.setup();
      render(<FinInputBase label="Discount" prefix="LKR" suffix="%" leading={<FinIcon name="search" />} />);
      const input = screen.getByRole('textbox');
      const content = input.parentElement!;
      for (const part of [content, content.parentElement!, screen.getByText('search'), screen.getByText('LKR'), screen.getByText('%')]) {
        input.blur();
        await user.click(part);
        expect(input).toHaveFocus();
      }
    });

    it('works inside a focusable container, such as a side sheet', async () => {
      const user = userEvent.setup();
      render(
        <div tabIndex={-1}>
          <FinInputBase label="Email" />
        </div>,
      );
      await user.click(screen.getByRole('textbox').parentElement!);
      expect(screen.getByRole('textbox')).toHaveFocus();
    });

    it('leaves a button in the field its own press', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(<FinInputBase label="Email" trailing={<button type="button" onClick={onClick}>Clear</button>} />);
      await user.click(screen.getByRole('button', { name: 'Clear' }));
      expect(onClick).toHaveBeenCalledOnce();
      expect(screen.getByRole('button', { name: 'Clear' })).toHaveFocus();
    });

    it('does nothing when disabled', async () => {
      const user = userEvent.setup();
      render(<FinInputBase label="Email" disabled />);
      await user.click(screen.getByRole('textbox').parentElement!);
      expect(screen.getByRole('textbox')).not.toHaveFocus();
    });
  });
});
