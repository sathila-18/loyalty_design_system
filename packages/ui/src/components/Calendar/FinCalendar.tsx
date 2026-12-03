'use client';

import {
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { FinButton } from '../Button';
import { FinListStandard } from '../ListStandard';
import { FinMenu } from '../Menu';
import {
  addDays,
  addMonths,
  addMonthsToDate,
  endOfWeek,
  isISODate,
  localToday,
  longDate,
  monthGrid,
  monthOf,
  monthTitle,
  MONTH_NAMES,
  nextRange,
  startOfWeek,
  WEEKDAYS,
  type FinDateRange,
} from './calendarDates';

export type { FinDateRange };
import * as styles from './FinCalendar.styles';

/**
 * The month's title (shadcn's `captionLayout`): `label` the title as text; `dropdown` a month and a year menu;
 * `dropdown-months` / `dropdown-years` one menu, the other part as text. `grid` (ours, not shadcn's): the title is a
 * button that shows the years, then the months, in place of the days.
 */
export type FinCalendarCaptionLayout = 'label' | 'dropdown' | 'dropdown-months' | 'dropdown-years' | 'grid';

interface FinCalendarCommonProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  /** The earliest date that can be chosen, as YYYY-MM-DD. */
  min?: string;
  /** The latest date that can be chosen, as YYYY-MM-DD. */
  max?: string;
  /** Rules out other dates (weekends, holidays…): return `true` for a date (YYYY-MM-DD) that can't be chosen. */
  isDateDisabled?: (date: string) => boolean;
  /** Months shown side by side. Default 1 (2 for FinDateRangePicker). */
  numberOfMonths?: 1 | 2;
  /** The (first) month shown at first, as YYYY-MM. Default: the chosen date's month, or today's. */
  defaultMonth?: string;
  /** Called with the (first) month shown, as YYYY-MM, when it changes. */
  onMonthChange?: (month: string) => void;
  /**
   * Today, as YYYY-MM-DD (marked, and the month shown when nothing is chosen). Default: the viewer's today, worked out
   * after the first render (so the server and the client agree). Set it in stories and tests.
   */
  today?: string;
  /** The previous month button's name. Default "Previous month". */
  previousLabel?: string;
  /** The next month button's name. Default "Next month". */
  nextLabel?: string;
  /**
   * Code only (2 Dec 2026, shadcn's `captionLayout`): the title as text (`label`, default), or menus to pick the month
   * and year (`dropdown`; `dropdown-months` or `dropdown-years` for one of them), e.g. for a date of birth; or `grid`
   * (3 Dec 2026): the title opens the years, then the months, inside the calendar, in place of the days. The years
   * run from `min`'s to `max`'s; without them, 100 years before today to 10 after. Two months: on the first only.
   */
  captionLayout?: FinCalendarCaptionLayout;
  /** The month menu's name. Default "Month". */
  monthLabel?: string;
  /** The year menu's name. Default "Year". */
  yearLabel?: string;
}

export interface FinCalendarSingleProps extends FinCalendarCommonProps {
  /** One date (default), or a range. */
  mode?: 'single';
  /** The chosen date (controlled), as YYYY-MM-DD; `null` for none. */
  value?: string | null;
  /** The date chosen at first (uncontrolled). */
  defaultValue?: string;
  /** Called with the date chosen, as YYYY-MM-DD. */
  onChange?: (date: string) => void;
}

export interface FinCalendarRangeProps extends FinCalendarCommonProps {
  mode: 'range';
  /** The chosen range (controlled). */
  value?: FinDateRange | null;
  /** The range chosen at first (uncontrolled). */
  defaultValue?: FinDateRange;
  /** Called on each pick: the start first (`to` null), then the whole range. */
  onChange?: (range: FinDateRange) => void;
}

export type FinCalendarProps = FinCalendarSingleProps | FinCalendarRangeProps;

const EMPTY_RANGE: FinDateRange = { from: null, to: null };

/** Years listed without `min` / `max`: 100 before today's and 10 after (only the list; any date can still be chosen). */
const YEARS_BEFORE = 100;
const YEARS_AFTER = 10;

/** The month and year menus' height: six rows or so, then they scroll (decided by design 3 Dec 2026). */
const MENU_HEIGHT = 'calc(2 * var(--fin-size-120))';

/** Years or months in a row, in the `grid` view. */
const GRID_COLUMNS = 3;

interface CaptionOption {
  value: string;
  text: string;
  disabled?: boolean;
}

/**
 * A month or year menu in the title: a Tertiary Small button in the title's colour with a down arrow (up while open, as
 * the row count's), opening a select menu (FinMenu `kind="select"`); choosing one shows that month.
 */
function CaptionSelect({ label, value, options, onSelect }: { label: string; value: string; options: CaptionOption[]; onSelect: (value: string) => void }) {
  const text = options.find((option) => option.value === value)?.text ?? value;
  return (
    <FinMenu
      kind="select"
      label={label}
      maxHeight={MENU_HEIGHT}
      trigger={(menuProps) => (
        <FinButton
          {...menuProps}
          variant="tertiary"
          size="small"
          contentTone="primary"
          icon="trailing"
          iconName={menuProps['aria-expanded'] ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
          // The visible text first, then what it is (WCAG 2.5.3): "Aug, Month".
          aria-label={`${text}, ${label}`}
        >
          {text}
        </FinButton>
      )}
    >
      {options.map((option) => (
        <FinListStandard
          key={option.value}
          as="li"
          size="small"
          density="compact"
          behavior="option"
          divider={false}
          title={option.text}
          selected={option.value === value}
          disabled={!!option.disabled}
          onClick={() => onSelect(option.value)}
        />
      ))}
    </FinMenu>
  );
}

/**
 * The years or months in place of the days (`captionLayout="grid"`): one choice (radios), in a box of the days' size,
 * which scrolls. It opens on the chosen one; the arrow keys, Home and End move, Enter or Space chooses, Escape goes
 * back to the days.
 */
function CaptionGrid({
  label,
  value,
  options,
  look,
  onSelect,
  onClose,
}: {
  label: string;
  value: string;
  options: CaptionOption[];
  look: keyof typeof styles.options;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(value);

  // Focus on the chosen one, in the middle. Only the list scrolls (scrollIntoView would move the page too).
  useLayoutEffect(() => {
    const box = list.current;
    const chosen = box?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!box || !chosen) return;
    chosen.focus({ preventScroll: true });
    box.scrollTop = chosen.offsetTop - (box.clientHeight - chosen.offsetHeight) / 2;
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      // Back to the days only: the picker's menu around it stays open.
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    const index = options.findIndex((option) => option.value === active);
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - GRID_COLUMNS,
      ArrowDown: index + GRID_COLUMNS,
      Home: 0,
      End: options.length - 1,
    };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = options[to];
    if (!next) return;
    setActive(next.value);
    list.current?.querySelectorAll<HTMLElement>('[role="radio"]')[to]?.focus();
  };

  return (
    <div ref={list} role="radiogroup" tabIndex={-1} aria-label={label} className={styles.options[look]} onKeyDown={onKeyDown}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-disabled={option.disabled || undefined}
            tabIndex={option.value === active ? 0 : -1}
            className={chosen ? styles.option.selected : option.disabled ? styles.option.disabled : styles.option.default}
            onClick={() => {
              if (!option.disabled) onSelect(option.value);
            }}
          >
            {option.text}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A calendar (code first, 13 Nov 2026; no Figma component: shadcn's calendar in this system's tokens; DESIGN.md §9).
 * Weeks start on Monday; each month shows six weeks. `mode="single"` picks a date; `mode="range"` a start, then an
 * end, with the days between on a band (previewed while hovering). Dates are YYYY-MM-DD, as FinDateField's.
 * Keyboard as WAI-ARIA's date picker dialog: the arrow keys move by a day or a week, Home / End to the week's start
 * or end, Page Up / Page Down by a month (with Shift a year), Enter or Space chooses. One day is in the tab order.
 * Used on its own or in FinDatePicker and FinDateRangePicker.
 */
export const FinCalendar = forwardRef<HTMLDivElement, FinCalendarProps>(function FinCalendar(props, ref) {
  const {
    mode = 'single',
    value,
    defaultValue,
    onChange,
    min,
    max,
    isDateDisabled,
    numberOfMonths = 1,
    defaultMonth,
    onMonthChange,
    today: todayProp,
    previousLabel = 'Previous month',
    nextLabel = 'Next month',
    captionLayout = 'label',
    monthLabel = 'Month',
    yearLabel = 'Year',
    className,
    ...rest
  } = props;

  const id = useId();
  const isRange = mode === 'range';

  // The chosen date or range, controlled or not.
  const [ownValue, setOwnValue] = useState<string | FinDateRange | null>(defaultValue ?? null);
  const current = value !== undefined ? value : ownValue;
  const single = !isRange && typeof current === 'string' && isISODate(current) ? current : null;
  const range: FinDateRange = isRange && current && typeof current === 'object' ? current : EMPTY_RANGE;

  // Today: known only after the first render, unless given (no clock during render, for Next.js).
  const [clockToday, setClockToday] = useState<string | null>(null);
  useEffect(() => {
    // Deliberate: the clock is read only after the first render, so the server and the client agree (Next.js).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!todayProp) setClockToday(localToday());
  }, [todayProp]);
  const today = todayProp ?? clockToday;

  const anchor = (isRange ? range.from : single) ?? null;
  const [ownMonth, setOwnMonth] = useState<string | null>(() =>
    defaultMonth && /^\d{4}-\d{2}$/.test(defaultMonth) ? defaultMonth : anchor ? monthOf(anchor) : todayProp ? monthOf(todayProp) : null,
  );
  const shownMonth = ownMonth ?? (today ? monthOf(today) : null);
  const shownMonths = shownMonth ? Array.from({ length: numberOfMonths }, (_, i) => addMonths(shownMonth, i)) : [];
  const lastMonth = shownMonths.at(-1);

  const isVisible = (date: string | null | undefined): date is string =>
    !!date && !!shownMonth && !!lastMonth && monthOf(date) >= shownMonth && monthOf(date) <= lastMonth;

  // The day in the tab order (roving focus): the one moved to with the keys, else the chosen one, today or the 1st.
  const [focused, setFocused] = useState<string | null>(null);
  const active = isVisible(focused)
    ? focused
    : isVisible(anchor)
      ? anchor
      : isVisible(today)
        ? today
        : shownMonth
          ? `${shownMonth}-01`
          : null;

  const [hovered, setHovered] = useState<string | null>(null);

  const showMonth = (month: string) => {
    setOwnMonth(month);
    onMonthChange?.(month);
  };

  const isDisabled = (date: string) => (!!min && date < min) || (!!max && date > max) || !!isDateDisabled?.(date);

  const choose = (date: string) => {
    if (isDisabled(date)) return;
    setFocused(date);
    if (isRange) {
      const next = nextRange(range, date);
      if (value === undefined) setOwnValue(next);
      (onChange as FinCalendarRangeProps['onChange'])?.(next);
    } else {
      if (value === undefined) setOwnValue(date);
      (onChange as FinCalendarSingleProps['onChange'])?.(date);
    }
  };

  // After a key moves the day, focus follows it (once its button is rendered).
  const root = useRef<HTMLDivElement | null>(null);
  const moveFocus = useRef(false);
  // `captionLayout="grid"`: what's shown in the first month's box.
  const [view, setView] = useState<'days' | 'months' | 'years'>('days');
  const titleButton = useRef<HTMLButtonElement | null>(null);
  const closeView = () => {
    setView('days');
    titleButton.current?.focus();
  };
  useLayoutEffect(() => {
    if (!moveFocus.current || !active) return;
    moveFocus.current = false;
    root.current?.querySelector<HTMLButtonElement>(`[data-date="${active}"]`)?.focus();
    // `view`: back from the months, focus goes to a day.
  }, [active, view]);

  const moveTo = (date: string) => {
    moveFocus.current = true;
    setFocused(date);
    if (isRange) setHovered(date);
    if (shownMonth && lastMonth) {
      if (monthOf(date) < shownMonth) showMonth(monthOf(date));
      else if (monthOf(date) > lastMonth) showMonth(addMonths(monthOf(date), 1 - numberOfMonths));
    }
  };

  const onGridKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    if (!active) return;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(active, -1),
      ArrowRight: () => addDays(active, 1),
      ArrowUp: () => addDays(active, -7),
      ArrowDown: () => addDays(active, 7),
      Home: () => startOfWeek(active),
      End: () => endOfWeek(active),
      PageUp: () => addMonthsToDate(active, event.shiftKey ? -12 : -1),
      PageDown: () => addMonthsToDate(active, event.shiftKey ? 12 : 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    moveTo(move());
  };

  // The range drawn: the chosen one, or while only the start is chosen, up to the day hovered (a preview).
  const rangeEnd = range.to ?? (range.from && hovered ? hovered : null);
  const [bandFrom, bandTo] =
    range.from && rangeEnd ? (rangeEnd < range.from ? [rangeEnd, range.from] : [range.from, rangeEnd]) : [null, null];

  // The title's menus: the first month shown, kept within `min` / `max` (with two months, the second's too).
  const firstAllowed = min ? monthOf(min) : null;
  const lastAllowed = max ? addMonths(monthOf(max), 1 - numberOfMonths) : null;
  const clampMonth = (month: string) =>
    firstAllowed && month < firstAllowed ? firstAllowed : lastAllowed && month > lastAllowed ? lastAllowed : month;
  const shownYear = shownMonth ? Number(shownMonth.slice(0, 4)) : 0;
  const thisYear = today ? Number(today.slice(0, 4)) : shownYear;
  const firstYear = Math.min(min ? Number(min.slice(0, 4)) : thisYear - YEARS_BEFORE, shownYear);
  const lastYear = Math.max(max ? Number(max.slice(0, 4)) : thisYear + YEARS_AFTER, shownYear);
  // Short month names in the menu and its button ("Aug"; decided by design 2 Dec 2026); the hidden title stays full.
  const monthOptions: CaptionOption[] = MONTH_NAMES.map((name, i) => {
    const month = `${String(shownYear).padStart(4, '0')}-${String(i + 1).padStart(2, '0')}`;
    return { value: month.slice(5), text: name.slice(0, 3), disabled: (!!firstAllowed && month < firstAllowed) || (!!lastAllowed && month > lastAllowed) };
  });
  const yearOptions: CaptionOption[] = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => {
    const year = String(firstYear + i).padStart(4, '0');
    return { value: year, text: year };
  });
  const monthMenu = captionLayout === 'dropdown' || captionLayout === 'dropdown-months';
  const yearMenu = captionLayout === 'dropdown' || captionLayout === 'dropdown-years';

  const canGoBack = !!shownMonth && !(min && addMonths(shownMonth, -1) < monthOf(min));
  const canGoOn = !!lastMonth && !(max && addMonths(lastMonth, 1) > monthOf(max));

  return (
    <div
      {...rest}
      ref={(node) => {
        root.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      className={className ? `${styles.root} ${className}` : styles.root}
      data-mode={mode}
    >
      <div className={styles.months}>
        {shownMonths.map((month, index) => {
          const titleId = `${id}-title-${index}`;
          return (
            // Keyed by position, not month: a new month keeps the header (focus stays on its menus) and the title's live
            // region, which then announces the change.
            <div key={index} className={styles.month}>
              <div className={styles.header}>
                <h2 id={titleId} className={index === 0 && captionLayout !== 'label' ? styles.titleHidden : styles.title} aria-live="polite">
                  {monthTitle(month)}
                </h2>
                {index === 0 && captionLayout === 'grid' && (
                  <div className={styles.caption}>
                    <div className={styles.captionParts}>
                      <FinButton
                        ref={titleButton}
                        variant="tertiary"
                        size="small"
                        contentTone="primary"
                        icon="trailing"
                        iconName={view === 'days' ? 'keyboard_arrow_down' : 'keyboard_arrow_up'}
                        aria-label={`${monthTitle(month)}, ${yearLabel}`}
                        aria-expanded={view !== 'days'}
                        onClick={() => setView(view === 'days' ? 'years' : 'days')}
                        onKeyDown={(event) => {
                          if (event.key !== 'Escape' || view === 'days') return;
                          event.preventDefault();
                          event.stopPropagation();
                          closeView();
                        }}
                      >
                        {monthTitle(month)}
                      </FinButton>
                    </div>
                  </div>
                )}
                {index === 0 && captionLayout !== 'label' && captionLayout !== 'grid' && (
                  // The menus stand in for the title; the title above stays for screen readers (it names the grid).
                  <div className={styles.caption}>
                    <div className={styles.captionParts}>
                      {monthMenu ? (
                        <CaptionSelect
                          label={monthLabel}
                          value={month.slice(5)}
                          options={monthOptions}
                          onSelect={(mm) => showMonth(clampMonth(`${month.slice(0, 4)}-${mm}`))}
                        />
                      ) : (
                        <span className={styles.captionText} aria-hidden="true">
                          {MONTH_NAMES[Number(month.slice(5)) - 1]!.slice(0, 3)}
                        </span>
                      )}
                      {yearMenu ? (
                        <CaptionSelect
                          label={yearLabel}
                          value={month.slice(0, 4)}
                          options={yearOptions}
                          onSelect={(year) => showMonth(clampMonth(`${year}-${month.slice(5)}`))}
                        />
                      ) : (
                        <span className={styles.captionText} aria-hidden="true">
                          {month.slice(0, 4)}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {index === 0 && view === 'days' && (
                  <FinButton
                    className={styles.previous}
                    variant="tertiary"
                    size="small"
                    iconTone="secondary"
                    icon="only-icon"
                    iconName="chevron_left"
                    disabled={!canGoBack}
                    onClick={() => shownMonth && showMonth(addMonths(shownMonth, -1))}
                  >
                    {previousLabel}
                  </FinButton>
                )}
                {index === shownMonths.length - 1 && (index > 0 || view === 'days') && (
                  <FinButton
                    className={styles.next}
                    variant="tertiary"
                    size="small"
                    iconTone="secondary"
                    icon="only-icon"
                    iconName="chevron_right"
                    disabled={!canGoOn}
                    onClick={() => shownMonth && showMonth(addMonths(shownMonth, 1))}
                  >
                    {nextLabel}
                  </FinButton>
                )}
              </div>
              <div className={styles.body}>
                <table
                  role="grid"
                  className={index === 0 && view !== 'days' ? styles.grid.hidden : styles.grid.shown}
                  aria-labelledby={titleId}
                  onKeyDown={onGridKeyDown}
                  onMouseLeave={() => setHovered(null)}
                >
                  <thead>
                    <tr>
                      {WEEKDAYS.map((name) => (
                        <th key={name.short} scope="col" abbr={name.long} className={styles.weekday}>
                          {name.short}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {monthGrid(month).map((week) => (
                      <tr key={week[0]}>
                        {week.map((date) => {
                          const outside = monthOf(date) !== month;
                          // Two months side by side: another month's days are left empty (they're in the other grid).
                          if (outside && numberOfMonths > 1) return <td key={date} className={styles.cell.none} />;
                          const disabled = isDisabled(date);
                          const isEnd = isRange ? date === range.from || date === range.to : date === single;
                          const inBand = !!bandFrom && !!bandTo && bandFrom !== bandTo && date >= bandFrom && date <= bandTo;
                          const chosen = isRange ? !!range.from && !!range.to && date >= range.from && date <= range.to : isEnd;
                          const cell = !inBand
                            ? styles.cell.none
                            : date === bandFrom
                              ? styles.cell.start
                              : date === bandTo
                                ? styles.cell.end
                                : styles.cell.band;
                          const look = isEnd
                            ? styles.day.selected
                            : disabled
                              ? styles.day.disabled
                              : inBand
                                ? styles.day.band
                                : outside
                                  ? styles.day.outside
                                  : styles.day.default;
                          const isToday = date === today;
                          return (
                            <td key={date} className={cell} aria-selected={chosen}>
                              <button
                                type="button"
                                className={isToday && !isEnd ? `${look} ${styles.today}` : look}
                                tabIndex={date === active ? 0 : -1}
                                aria-label={longDate(date)}
                                aria-current={isToday ? 'date' : undefined}
                                aria-disabled={disabled || undefined}
                                data-date={date}
                                data-selected={isEnd || undefined}
                                data-in-range={(inBand && !isEnd) || undefined}
                                data-outside={outside || undefined}
                                // FinMenu puts focus here when a picker opens (DESIGN.md §9.64).
                                data-menu-focus={date === active || undefined}
                                onClick={() => choose(date)}
                                onMouseEnter={isRange ? () => setHovered(date) : undefined}
                                onFocus={() => {
                                  setFocused(date);
                                  if (isRange) setHovered(date);
                                }}
                              >
                                {Number(date.slice(8, 10))}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {index === 0 && view === 'years' && (
                  <CaptionGrid
                    key="years"
                    label={yearLabel}
                    look="years"
                    value={month.slice(0, 4)}
                    options={yearOptions}
                    onClose={closeView}
                    onSelect={(year) => {
                      showMonth(clampMonth(`${year}-${month.slice(5)}`));
                      setView('months');
                    }}
                  />
                )}
                {index === 0 && view === 'months' && (
                  <CaptionGrid
                    key="months"
                    label={monthLabel}
                    look="months"
                    value={month.slice(5)}
                    options={monthOptions}
                    onClose={closeView}
                    onSelect={(mm) => {
                      moveFocus.current = true;
                      showMonth(clampMonth(`${month.slice(0, 4)}-${mm}`));
                      setView('days');
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
