import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { addMonthsToDate, isISODate, longDate, monthGrid, nextRange, weekday } from './calendarDates';
import { FinCalendar } from './FinCalendar';

const TODAY = '2026-08-12';
const day = (name: string) => screen.getByRole('button', { name });

describe('calendar dates', () => {
  it('starts weeks on Monday and always shows six', () => {
    const weeks = monthGrid('2026-08');
    expect(weeks).toHaveLength(6);
    expect(weeks[0]![0]).toBe('2026-07-27');
    expect(weekday('2026-08-03')).toBe(0);
  });

  it('keeps a month move within the month and checks real dates', () => {
    expect(addMonthsToDate('2026-01-31', 1)).toBe('2026-02-28');
    expect(isISODate('2026-02-31')).toBe(false);
    expect(longDate('2026-08-01')).toBe('Saturday, 1 August 2026');
  });

  it('picks a range: a start, then an end (an earlier end swaps them), then starts again', () => {
    expect(nextRange({ from: null, to: null }, '2026-08-10')).toEqual({ from: '2026-08-10', to: null });
    expect(nextRange({ from: '2026-08-10', to: null }, '2026-08-05')).toEqual({ from: '2026-08-05', to: '2026-08-10' });
    expect(nextRange({ from: '2026-08-05', to: '2026-08-10' }, '2026-08-20')).toEqual({ from: '2026-08-20', to: null });
  });
});

describe('FinCalendar', () => {
  it('is a grid named by its month, with weekday headers and named days', () => {
    render(<FinCalendar today={TODAY} />);
    expect(screen.getByRole('grid', { name: 'August 2026' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Mo' })).toHaveAttribute('abbr', 'Monday');
    expect(day('Wednesday, 12 August 2026')).toHaveAttribute('aria-current', 'date');
  });

  it('chooses a date with a click and marks it selected', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FinCalendar today={TODAY} onChange={onChange} />);
    await user.click(day('Saturday, 1 August 2026'));
    expect(onChange).toHaveBeenCalledWith('2026-08-01');
    expect(day('Saturday, 1 August 2026').closest('td')).toHaveAttribute('aria-selected', 'true');
  });

  it('has one day in the tab order: the chosen one', () => {
    render(<FinCalendar today={TODAY} defaultValue="2026-08-20" />);
    expect(day('Thursday, 20 August 2026')).toHaveAttribute('tabindex', '0');
    expect(day('Wednesday, 12 August 2026')).toHaveAttribute('tabindex', '-1');
  });

  it('moves with the keys and changes month at the edges', async () => {
    const user = userEvent.setup();
    render(<FinCalendar today={TODAY} defaultValue="2026-08-31" />);
    day('Monday, 31 August 2026').focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument();
    expect(day('Tuesday, 1 September 2026')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(day('Tuesday, 25 August 2026')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(day('Monday, 24 August 2026')).toHaveFocus();
    await user.keyboard('{End}');
    expect(day('Sunday, 30 August 2026')).toHaveFocus();
    await user.keyboard('{PageDown}');
    expect(day('Wednesday, 30 September 2026')).toHaveFocus();
    await user.keyboard('{Shift>}{PageUp}{/Shift}');
    expect(day('Tuesday, 30 September 2025')).toHaveFocus();
  });

  it('chooses with Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FinCalendar today={TODAY} onChange={onChange} />);
    day('Wednesday, 12 August 2026').focus();
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onChange).toHaveBeenCalledWith('2026-08-13');
  });

  it('shows the previous and next months with the buttons', async () => {
    const user = userEvent.setup();
    render(<FinCalendar today={TODAY} />);
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('grid', { name: 'July 2026' })).toBeInTheDocument();
  });

  it("doesn't choose a date outside min / max or ruled out, and stops the month buttons at the limits", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FinCalendar today={TODAY} min="2026-08-05" max="2026-08-25" isDateDisabled={(d) => d === '2026-08-10'} onChange={onChange} />);
    await user.click(day('Monday, 3 August 2026'));
    await user.click(day('Monday, 10 August 2026'));
    expect(onChange).not.toHaveBeenCalled();
    expect(day('Monday, 3 August 2026')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  it('picks a range with two clicks and marks the days between', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FinCalendar mode="range" today={TODAY} onChange={onChange} />);
    await user.click(day('Monday, 10 August 2026'));
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-08-10', to: null });
    await user.click(day('Thursday, 13 August 2026'));
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-08-10', to: '2026-08-13' });
    expect(day('Tuesday, 11 August 2026')).toHaveAttribute('data-in-range');
    expect(day('Tuesday, 11 August 2026').closest('td')).toHaveAttribute('aria-selected', 'true');
    expect(day('Friday, 14 August 2026').closest('td')).toHaveAttribute('aria-selected', 'false');
  });

  it('shows two months side by side, without the other month’s days', () => {
    render(<FinCalendar mode="range" numberOfMonths={2} today={TODAY} />);
    expect(screen.getByRole('grid', { name: 'August 2026' })).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Tuesday, 1 September 2026' })).toHaveLength(1);
  });

  it('works out today itself when not given', () => {
    render(<FinCalendar />);
    expect(screen.getAllByRole('grid')).toHaveLength(1);
    expect(document.querySelector('[aria-current="date"]')).not.toBeNull();
  });

  describe('captionLayout', () => {
    it('label (default): the title as text, no menus', () => {
      render(<FinCalendar today={TODAY} />);
      expect(screen.getByRole('heading', { name: 'August 2026' })).toBeVisible();
      expect(screen.queryByRole('button', { name: /Month/ })).toBeNull();
    });

    it('dropdown: picking a month and a year shows that month; the grid keeps its name', async () => {
      const user = userEvent.setup();
      const onMonthChange = vi.fn();
      render(<FinCalendar today={TODAY} captionLayout="dropdown" onMonthChange={onMonthChange} />);
      expect(screen.getByRole('grid', { name: 'August 2026' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Aug, Month' }));
      const months = screen.getByRole('listbox', { name: 'Month' });
      expect(screen.getByRole('option', { name: 'Aug' })).toHaveAttribute('aria-selected', 'true');
      expect(months.querySelectorAll('[role="option"]')).toHaveLength(12);
      await user.click(screen.getByRole('option', { name: 'Mar' }));
      expect(screen.queryByRole('listbox')).toBeNull();
      expect(screen.getByRole('button', { name: 'Mar, Month' })).toHaveFocus();

      await user.click(screen.getByRole('button', { name: '2026, Year' }));
      await user.click(screen.getByRole('option', { name: '1990' }));
      expect(screen.getByRole('grid', { name: 'March 1990' })).toBeInTheDocument();
      expect(onMonthChange).toHaveBeenLastCalledWith('1990-03');
    });

    it('years: 100 before today to 10 after without min / max; from min to max with them', async () => {
      const user = userEvent.setup();
      const { unmount } = render(<FinCalendar today={TODAY} captionLayout="dropdown-years" />);
      await user.click(screen.getByRole('button', { name: '2026, Year' }));
      let years = screen.getAllByRole('option').map((option) => option.textContent);
      expect(years[0]).toBe('1926');
      expect(years.at(-1)).toBe('2036');
      unmount();

      render(<FinCalendar today={TODAY} captionLayout="dropdown-years" min="2020-03-15" max="2028-06-01" />);
      await user.click(screen.getByRole('button', { name: '2026, Year' }));
      years = screen.getAllByRole('option').map((option) => option.textContent);
      expect(years).toEqual(['2020', '2021', '2022', '2023', '2024', '2025', '2026', '2027', '2028']);
    });

    it('min / max: months outside them are disabled, and a year change keeps the month within them', async () => {
      const user = userEvent.setup();
      render(<FinCalendar today={TODAY} captionLayout="dropdown" defaultMonth="2026-11" min="2020-03-15" max="2028-06-01" />);
      await user.click(screen.getByRole('button', { name: '2026, Year' }));
      await user.click(screen.getByRole('option', { name: '2028' }));
      // November 2028 is after max: June 2028 shows.
      expect(screen.getByRole('grid', { name: 'June 2028' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Jun, Month' }));
      expect(screen.getByRole('option', { name: 'Jun' })).not.toHaveAttribute('aria-disabled');
      expect(screen.getByRole('option', { name: 'Jul' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('dropdown-months: the month menu, the year as text; two months: menus on the first only', () => {
      const { unmount } = render(<FinCalendar today={TODAY} captionLayout="dropdown-months" />);
      expect(screen.getByRole('button', { name: 'Aug, Month' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Year/ })).toBeNull();
      unmount();

      render(<FinCalendar today={TODAY} mode="range" numberOfMonths={2} captionLayout="dropdown" />);
      expect(screen.getAllByRole('button', { name: /, Month$/ })).toHaveLength(1);
      expect(screen.getByRole('heading', { name: 'September 2026' })).toBeVisible();
    });

    it('keyboard: the menu opens on the chosen month; Escape closes it only', async () => {
      const user = userEvent.setup();
      render(<FinCalendar today={TODAY} captionLayout="dropdown" />);
      screen.getByRole('button', { name: 'Aug, Month' }).focus();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('option', { name: 'Aug' })).toHaveFocus();
      await user.keyboard('{ArrowDown}{Enter}');
      expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument();
      await user.keyboard('{Enter}');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('listbox')).toBeNull();
      expect(screen.getByRole('button', { name: 'Sep, Month' })).toHaveFocus();
    });
  });

  describe('captionLayout="grid"', () => {
    it('the title shows the years, then the months, then the days again', async () => {
      const user = userEvent.setup();
      const onMonthChange = vi.fn();
      render(<FinCalendar today={TODAY} captionLayout="grid" onMonthChange={onMonthChange} />);
      await user.click(screen.getByRole('button', { name: 'August 2026, Year' }));
      expect(screen.getByRole('radiogroup', { name: 'Year' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: '2026' })).toBeChecked();
      expect(screen.getByRole('radio', { name: '2026' })).toHaveFocus();
      expect(screen.queryByRole('button', { name: 'Next month' })).toBeNull();

      await user.click(screen.getByRole('radio', { name: '1990' }));
      expect(screen.getByRole('radiogroup', { name: 'Month' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Aug' })).toHaveFocus();

      await user.click(screen.getByRole('radio', { name: 'Mar' }));
      expect(screen.queryByRole('radiogroup')).toBeNull();
      expect(screen.getByRole('grid', { name: 'March 1990' })).toBeInTheDocument();
      expect(onMonthChange).toHaveBeenLastCalledWith('1990-03');
      expect(document.activeElement).toHaveAttribute('data-date', '1990-03-01');
    });

    it('keyboard: the arrow keys move by one and by a row, Enter chooses, Escape goes back to the days only', async () => {
      const user = userEvent.setup();
      const onKeyDown = vi.fn();
      render(
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div onKeyDown={(event) => event.key === 'Escape' && onKeyDown()}>
          <FinCalendar today={TODAY} captionLayout="grid" />
        </div>,
      );
      await user.click(screen.getByRole('button', { name: 'August 2026, Year' }));
      await user.keyboard('{ArrowDown}{ArrowLeft}');
      expect(screen.getByRole('radio', { name: '2028' })).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('radio', { name: 'Aug' })).toHaveFocus();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('radiogroup')).toBeNull();
      expect(screen.getByRole('button', { name: 'August 2028, Year' })).toHaveFocus();
      expect(onKeyDown).not.toHaveBeenCalled();
    });

    it('min / max: months outside them can’t be chosen', async () => {
      const user = userEvent.setup();
      render(<FinCalendar today={TODAY} max={TODAY} captionLayout="grid" />);
      await user.click(screen.getByRole('button', { name: 'August 2026, Year' }));
      await user.click(screen.getByRole('radio', { name: '2026' }));
      expect(screen.getByRole('radio', { name: 'Sep' })).toHaveAttribute('aria-disabled', 'true');
      await user.click(screen.getByRole('radio', { name: 'Sep' }));
      expect(screen.getByRole('radiogroup', { name: 'Month' })).toBeInTheDocument();
    });
  });
});
