import { TestBed } from '@angular/core/testing';
import { Header } from './header';

function setup(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(Header);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const menuButton = root.querySelector<HTMLButtonElement>('.menu-toggle')!;
  return { fixture, root, menuButton };
}

describe('Header', () => {
  it('labels the menu button for collapsing the docked sidebar', () => {
    const { menuButton, fixture } = setup({ navExpanded: true });
    expect(menuButton.getAttribute('aria-label')).toBe('Collapse navigation');
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(menuButton.getAttribute('aria-controls')).toBe('app-sidebar');

    fixture.componentRef.setInput('navExpanded', false);
    fixture.detectChanges();
    expect(menuButton.getAttribute('aria-label')).toBe('Expand navigation');
  });

  it('labels the menu button for opening the drawer on phones', () => {
    const { menuButton } = setup({ mobile: true, navExpanded: false });
    expect(menuButton.getAttribute('aria-label')).toBe('Open navigation');
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
  });

  it('emits when the menu button is pressed', () => {
    const { fixture, menuButton } = setup();
    let toggles = 0;
    fixture.componentInstance.menuToggle.subscribe(() => toggles++);
    menuButton.click();
    expect(toggles).toBe(1);
  });

  it('shows the signed-in user and role', () => {
    const { root } = setup({ userName: 'jdoe', roleLabel: 'Customer' });
    expect(root.querySelector('.user-name')?.textContent).toBe('jdoe');
    expect(root.querySelector('.user-chip .status-badge')?.textContent?.trim()).toBe('Customer');
  });
});
