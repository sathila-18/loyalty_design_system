import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { userEvent, within } from 'storybook/test';
import { FinCalendar, type FinCalendarCaptionLayout, type FinDateRange } from './FinCalendar';
import styles from './FinCalendar.stories.module.css';

/** The stories' fixed today, so they look the same every day (and in the visual checks). */
const TODAY = '2026-08-12';

interface Args {
  mode: 'single' | 'range';
  numberOfMonths: 1 | 2;
  min: string;
  max: string;
  noWeekends: boolean;
  captionLayout: FinCalendarCaptionLayout;
}

const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

/**
 * A calendar (code first, no Figma component: shadcn's calendar in this system's tokens; DESIGN.md §9). Weeks start on
 * Monday. Pick one date, or a range: a start, then an end, with a band between (previewed as you hover). With the
 * keyboard: the arrow keys, Home / End, Page Up / Page Down (Shift for a year), Enter or Space. Today (12/08/2026 in
 * these stories) has a stroke. FinDatePicker and FinDateRangePicker show it in a menu.
 */
const meta: Meta<Args> = {
  title: 'Components/Date picker/Calendar',
  args: { mode: 'single', numberOfMonths: 1, min: '', max: '', noWeekends: false, captionLayout: 'label' },
  argTypes: {
    mode: { control: 'inline-radio', options: ['single', 'range'], description: '`mode`' },
    numberOfMonths: { control: 'inline-radio', options: [1, 2], description: '`numberOfMonths`' },
    min: { control: 'text', description: '`min` (YYYY-MM-DD)' },
    max: { control: 'text', description: '`max` (YYYY-MM-DD)' },
    noWeekends: { control: 'boolean', description: '`isDateDisabled` (weekends here)' },
    captionLayout: {
      control: 'inline-radio',
      options: ['label', 'dropdown', 'dropdown-months', 'dropdown-years', 'grid'],
      description: '`captionLayout` (code only): the title as text, month and year menus, or years and months in the calendar',
    },
  },
  render: function Playground({ mode, numberOfMonths, min, max, noWeekends, captionLayout }) {
    const [date, setDate] = useState<string | null>(null);
    const [range, setRange] = useState<FinDateRange>({ from: null, to: null });
    const common = {
      today: TODAY,
      numberOfMonths,
      captionLayout,
      ...(min ? { min } : {}),
      ...(max ? { max } : {}),
      ...(noWeekends ? { isDateDisabled: isWeekend } : {}),
    };
    return (
      <div className={styles.column}>
        <div className={styles.card}>
          {mode === 'range' ? (
            <FinCalendar key="range" mode="range" {...common} value={range} onChange={setRange} />
          ) : (
            <FinCalendar key="single" {...common} value={date} onChange={setDate} />
          )}
        </div>
        <p className={styles.readout}>
          onChange: {mode === 'range' ? `${range.from ?? 'null'} → ${range.to ?? 'null'}` : (date ?? 'null')}
        </p>
      </div>
    );
  },
};
export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};

/** One date: nothing chosen (today marked), and 1 August 2026 chosen. */
export const Single: Story = {
  render: () => (
    <div className={styles.row}>
      <div className={styles.card}>
        <FinCalendar today={TODAY} />
      </div>
      <div className={styles.card}>
        <FinCalendar today={TODAY} defaultValue="2026-08-01" />
      </div>
    </div>
  ),
};

/** A range over two months: 20 August to 4 September 2026, with the band between. */
export const Range: Story = {
  render: () => (
    <div className={styles.card}>
      <FinCalendar mode="range" numberOfMonths={2} today={TODAY} defaultValue={{ from: '2026-08-20', to: '2026-09-04' }} />
    </div>
  ),
};

/** `min` and `max` (5 to 25 August 2026), and weekends ruled out with `isDateDisabled`. */
export const DisabledDates: Story = {
  name: 'Disabled dates',
  render: () => (
    <div className={styles.row}>
      <div className={styles.card}>
        <FinCalendar today={TODAY} min="2026-08-05" max="2026-08-25" />
      </div>
      <div className={styles.card}>
        <FinCalendar today={TODAY} isDateDisabled={isWeekend} />
      </div>
    </div>
  ),
};

/**
 * Month and year menus (`captionLayout`, code only; shadcn's month and year selector), to reach a far date quickly,
 * such as a date of birth: `dropdown` (both), `dropdown-months` and `dropdown-years` (one, the other as text). The
 * years run 100 before today to 10 after, or from `min` to `max`.
 */
export const MonthAndYearMenus: Story = {
  name: 'Month and year menus',
  render: () => (
    <div className={styles.row}>
      {(['dropdown', 'dropdown-months', 'dropdown-years'] as const).map((layout) => (
        <div key={layout} className={styles.card}>
          <FinCalendar today={TODAY} captionLayout={layout} />
        </div>
      ))}
    </div>
  ),
};

/** The year menu open: it scrolls to the year shown (2026), as a native select. */
export const YearMenuOpen: Story = {
  name: 'Year menu open',
  render: () => (
    <div className={styles.card}>
      <FinCalendar today={TODAY} captionLayout="dropdown" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: '2026, Year' }));
  },
};

/**
 * Years and months inside the calendar (`captionLayout="grid"`, code only): the title opens the years in place of the
 * days; choosing one shows its months, and choosing a month goes back to the days. The calendar keeps its size.
 */
export const YearsInTheCalendar: Story = {
  name: 'Years in the calendar',
  render: () => (
    <div className={styles.card}>
      <FinCalendar today={TODAY} captionLayout="grid" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'August 2026, Year' }));
  },
};

/** The months, after a year is chosen; those outside `min` and `max` (here, after August 2026) can't be. */
export const MonthsInTheCalendar: Story = {
  name: 'Months in the calendar',
  render: () => (
    <div className={styles.card}>
      <FinCalendar today={TODAY} max={TODAY} captionLayout="grid" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'August 2026, Year' }));
    await userEvent.click(canvas.getByRole('radio', { name: '2026' }));
  },
};
