import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { forwardRef, type AnchorHTMLAttributes } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinSideNav, type FinSideNavSection } from './FinSideNav';

const SECTIONS: FinSideNavSection[] = [
  { icon: 'home', label: 'Dashboard', href: '/' },
  {
    icon: 'loyalty',
    label: 'Loyalty management',
    pages: [
      { label: 'Program configuration', href: '/loyalty/program' },
      { label: 'Tier management', href: '/loyalty/tiers' },
    ],
  },
  { icon: 'sports_esports', label: 'Gamification', pages: [{ label: 'Badge management', href: '/gamification/badges' }] },
];

const PROFILE = { name: 'Olivia James', email: 'oliviajames@email.com', initials: 'OJ' };

/** jsdom has no matchMedia: a stand-in whose width can be changed. */
let wide = true;
const listeners = new Set<() => void>();
beforeEach(() => {
  wide = true;
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('1280') ? wide : true;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  listeners.clear();
});

const nav = () => screen.getByRole('navigation', { name: 'Main' });

describe('FinSideNav', () => {
  it('is a navigation landmark with the sections in a list', () => {
    render(<FinSideNav sections={SECTIONS} currentHref="/" />);
    expect(within(nav()).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Loyalty management' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('marks the current page and opens only its section', () => {
    render(<FinSideNav sections={SECTIONS} currentHref="/loyalty/tiers" />);
    expect(screen.getByRole('button', { name: 'Loyalty management' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Gamification' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: 'Tier management' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });

  it('marks a section link as the current page', () => {
    render(<FinSideNav sections={SECTIONS} currentHref="/" />);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });

  it('opening a section closes the others; clicking the open one closes it', async () => {
    const user = userEvent.setup();
    render(<FinSideNav sections={SECTIONS} currentHref="/loyalty/tiers" />);
    const loyalty = screen.getByRole('button', { name: 'Loyalty management' });
    const gamification = screen.getByRole('button', { name: 'Gamification' });

    await user.click(gamification);
    expect(gamification).toHaveAttribute('aria-expanded', 'true');
    expect(loyalty).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: 'Badge management' })).toBeInTheDocument();

    await user.click(gamification);
    expect(gamification).toHaveAttribute('aria-expanded', 'false');
  });

  it('a new current page opens its section', () => {
    const { rerender } = render(<FinSideNav sections={SECTIONS} currentHref="/" />);
    rerender(<FinSideNav sections={SECTIONS} currentHref="/gamification/badges" />);
    expect(screen.getByRole('button', { name: 'Gamification' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Badge management' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the logo only when expanded', async () => {
    const user = userEvent.setup();
    render(<FinSideNav sections={SECTIONS} logo={<span>Acme</span>} />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Collapse menu' }));
    expect(screen.queryByText('Acme')).toBeNull();
  });

  it('the collapse button switches the type and reports it', async () => {
    const user = userEvent.setup();
    const onTypeChange = vi.fn();
    render(<FinSideNav sections={SECTIONS} onTypeChange={onTypeChange} />);
    const collapse = screen.getByRole('button', { name: 'Collapse menu' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');

    await user.click(collapse);
    expect(onTypeChange).toHaveBeenLastCalledWith('minimized');
    expect(nav()).toHaveAttribute('data-type', 'minimized');
    expect(screen.getByRole('button', { name: 'Expand menu' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('is collapsed below 1280 and expanded from 1280, unless a default is given', () => {
    wide = false;
    const { unmount } = render(<FinSideNav sections={SECTIONS} />);
    expect(nav()).toHaveAttribute('data-type', 'minimized');
    unmount();

    render(<FinSideNav sections={SECTIONS} defaultType="expanded" />);
    expect(nav()).toHaveAttribute('data-type', 'expanded');
  });

  it('follows the window crossing 1280', () => {
    render(<FinSideNav sections={SECTIONS} />);
    expect(nav()).toHaveAttribute('data-type', 'expanded');
    wide = false;
    act(() => listeners.forEach((listener) => listener()));
    expect(nav()).toHaveAttribute('data-type', 'minimized');
  });

  it('minimized: labels stay the names; clicking a section expands the nav and opens it', async () => {
    const user = userEvent.setup();
    const onTypeChange = vi.fn();
    render(<FinSideNav sections={SECTIONS} type="minimized" onTypeChange={onTypeChange} />);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Gamification' }));
    expect(onTypeChange).toHaveBeenCalledWith('expanded');
  });

  it('shows the user; with an href the row is one link named by the user', () => {
    render(<FinSideNav sections={SECTIONS} profile={{ ...PROFILE, href: '/account' }} />);
    const link = screen.getByRole('link', { name: 'Olivia James' });
    expect(link).toHaveAttribute('href', '/account');
    expect(screen.getByText('oliviajames@email.com')).toBeInTheDocument();
    expect(nav()).toHaveTextContent('keyboard_arrow_right');
  });

  it('a static user row has no link and no chevron', () => {
    render(<FinSideNav sections={SECTIONS} profile={PROFILE} />);
    expect(screen.getByText('Olivia James')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Olivia James' })).toBeNull();
    expect(nav()).not.toHaveTextContent('keyboard_arrow_right');
  });

  it('a user row with onClick is a button', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<FinSideNav sections={SECTIONS} profile={{ ...PROFILE, onClick }} />);
    await user.click(screen.getByRole('button', { name: 'Olivia James' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('minimized: the user is the avatar, still named; with initials showing, the name starts with them', () => {
    const { rerender } = render(<FinSideNav sections={SECTIONS} type="minimized" profile={{ ...PROFILE, href: '/account' }} />);
    expect(screen.getByRole('link', { name: 'OJ, Olivia James' })).toHaveAttribute('href', '/account');
    expect(screen.queryByText('oliviajames@email.com')).toBeNull();
    rerender(<FinSideNav sections={SECTIONS} type="minimized" profile={{ ...PROFILE, src: '/olivia.jpg', href: '/account' }} />);
    expect(screen.getByRole('link', { name: 'Olivia James' })).toBeInTheDocument();
  });

  it('uses the router link component for every link', () => {
    const RouterLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement>>(function RouterLink(props, ref) {
      return <a {...props} ref={ref} data-router="">{props.children}</a>;
    });
    render(<FinSideNav sections={SECTIONS} currentHref="/loyalty/program" linkAs={RouterLink} profile={{ ...PROFILE, href: '/account' }} />);
    for (const name of ['Dashboard', 'Program configuration', 'Olivia James']) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('data-router');
    }
  });

  it('takes its own name', () => {
    render(<FinSideNav sections={SECTIONS} aria-label="Admin" />);
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument();
  });

  it('profile menu: the user row opens an account menu (expanded), its arrow up while open', async () => {
    const user = userEvent.setup();
    const onLogOut = vi.fn();
    render(
      <FinSideNav
        sections={SECTIONS}
        type="expanded"
        profile={{
          name: 'Olivia James',
          email: 'olivia@email.com',
          menu: [
            { label: 'Settings', icon: 'settings', onSelect: () => {} },
            { label: 'Log out', icon: 'logout', onSelect: onLogOut, separator: true },
          ],
        }}
      />,
    );
    const row = screen.getByRole('button', { name: 'Olivia James' });
    expect(row).toHaveAttribute('aria-haspopup', 'menu');
    expect(row.closest('[data-size]')).toHaveTextContent('keyboard_arrow_down');
    await user.click(row);
    expect(screen.getByRole('menu', { name: 'Account' })).toBeInTheDocument();
    expect(row.closest('[data-size]')).toHaveTextContent('keyboard_arrow_up');
    expect(screen.getByRole('separator')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    expect(onLogOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('profile menu when minimized: the avatar opens it', async () => {
    const user = userEvent.setup();
    render(
      <FinSideNav sections={SECTIONS} type="minimized" profile={{ name: 'Olivia James', menu: [{ label: 'Settings', onSelect: () => {} }] }} />,
    );
    await user.click(screen.getByRole('button', { name: 'Olivia James' }));
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
  });

  it('account menu: the user, their role and the Theme row; picking a theme keeps it open', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <FinSideNav
        sections={SECTIONS}
        type="expanded"
        profile={{
          ...PROFILE,
          role: 'Admin',
          menu: [
            { label: 'My profile', onSelect: () => {} },
            { label: 'Settings', onSelect: () => {} },
            { type: 'theme', value: 'light', onValueChange },
            { label: 'Log out', onSelect: () => {}, separator: true },
          ],
        }}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Olivia James' }));
    const menu = screen.getByRole('menu', { name: 'Account' });
    expect(menu).toHaveAccessibleDescription(/Olivia James.*oliviajames@email\.com.*Admin/);
    expect(menu.closest('[popover]')).toHaveAttribute('data-width', 'custom');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['My profile', 'Settings', 'Log out']);
    const group = within(menu).getByRole('group', { name: 'Theme' });
    const radios = within(group).getAllByRole('menuitemradio');
    ['System', 'Light', 'Dark'].forEach((name, i) => expect(radios[i]).toHaveAccessibleName(name));
    expect(within(group).getByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(group).getByRole('menuitemradio', { name: 'Dark' }));
    expect(onValueChange).toHaveBeenCalledWith('dark');
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('theme row options: only the listed choices show, in System, Light, Dark order; all three with fewer than two', async () => {
    const user = userEvent.setup();
    const expectChoices = async (options: ('system' | 'light' | 'dark')[] | undefined, expected: string[]) => {
      const { unmount } = render(
        <FinSideNav
          sections={SECTIONS}
          type="expanded"
          profile={{ ...PROFILE, menu: [{ type: 'theme', value: 'light', onValueChange: () => {}, ...(options ? { options } : {}) }] }}
        />,
      );
      await user.click(screen.getByRole('button', { name: 'Olivia James' }));
      const radios = within(screen.getByRole('group', { name: 'Theme' })).getAllByRole('menuitemradio');
      expect(radios).toHaveLength(expected.length);
      expected.forEach((name, i) => expect(radios[i]).toHaveAccessibleName(name));
      unmount();
    };
    await expectChoices(['dark', 'light'], ['Light', 'Dark']);
    await expectChoices(['light', 'system'], ['System', 'Light']);
    await expectChoices(['light'], ['System', 'Light', 'Dark']);
    await expectChoices(undefined, ['System', 'Light', 'Dark']);
  });

  it('menuDensity: compact makes the account menu rows compact (items and the Theme row); default without it', async () => {
    const user = userEvent.setup();
    const menu = [
      { label: 'Settings', onSelect: () => {} },
      { type: 'theme' as const, value: 'light' as const, onValueChange: () => {} },
    ];
    const { rerender } = render(<FinSideNav sections={SECTIONS} type="expanded" profile={{ ...PROFILE, menu }} />);
    await user.click(screen.getByRole('button', { name: 'Olivia James' }));
    expect(screen.getByRole('menuitem', { name: 'Settings' }).closest('[data-density]')).toHaveAttribute('data-density', 'default');
    rerender(<FinSideNav sections={SECTIONS} type="expanded" profile={{ ...PROFILE, menu, menuDensity: 'compact' }} />);
    expect(screen.getByRole('menuitem', { name: 'Settings' }).closest('[data-density]')).toHaveAttribute('data-density', 'compact');
    expect(screen.getByRole('group', { name: 'Theme' }).closest('[data-density]')).toHaveAttribute('data-density', 'compact');
  });

  it('theme row: each choice shows its name in a tooltip on hover; the first Escape closes the tooltip, the next the menu', async () => {
    const user = userEvent.setup();
    render(
      <FinSideNav
        sections={SECTIONS}
        type="expanded"
        profile={{ ...PROFILE, menu: [{ label: 'My profile', onSelect: () => {} }, { type: 'theme', value: 'light', onValueChange: () => {} }] }}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Olivia James' }));
    const dark = screen.getByRole('menuitemradio', { name: 'Dark' });
    await user.hover(dark);
    const shown = () => document.querySelector('[role="tooltip"]:not([hidden])');
    await waitFor(() => expect(shown()).toHaveTextContent('Dark'));
    // The name is already "Dark": the tooltip doesn't describe it again.
    expect(dark).not.toHaveAccessibleDescription();
    await user.keyboard('{Escape}');
    expect(shown()).toBeNull();
    expect(screen.getByRole('menu', { name: 'Account' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('variant tree: the open section\'s pages get the tree lines (decorative); links and names unchanged', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<FinSideNav sections={SECTIONS} type="expanded" currentHref="/loyalty/tiers" />);
    const tiers = screen.getByRole('link', { name: 'Tier management' });
    expect(tiers).not.toHaveAttribute('data-variant');
    rerender(<FinSideNav sections={SECTIONS} type="expanded" currentHref="/loyalty/tiers" variant="tree" />);
    const links = [screen.getByRole('link', { name: 'Program configuration' }), screen.getByRole('link', { name: 'Tier management' })];
    for (const link of links) expect(link).toHaveAttribute('data-variant', 'tree');
    expect(links[1]).toHaveAttribute('aria-current', 'page');
    expect(links[1]).toHaveAccessibleName('Tier management');
    // A closed section shows no pages, so no lines.
    await user.click(screen.getByRole('button', { name: 'Loyalty management' }));
    expect(screen.queryByRole('link', { name: 'Tier management' })).toBeNull();
    rerender(<FinSideNav sections={SECTIONS} type="minimized" currentHref="/loyalty/tiers" variant="tree" />);
    expect(document.querySelector('[data-variant="tree"]')).toBeNull();
  });
});
