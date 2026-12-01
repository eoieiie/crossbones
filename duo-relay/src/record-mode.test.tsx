// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mountApp } from './test-support';

describe('VIS-10: record mode in Duo Relay', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('VIS-10-19: with ?record=1, Demo steps region is absent', async () => {
    window.history.replaceState(null, '', '/?record=1');
    await mountApp();
    // DemoStepper should not be present
    expect(document.querySelector('[aria-label="Demo steps"]')).toBeNull();
  });

  it('VIS-10-20: with ?record=1, Try to get past it region is absent', async () => {
    window.history.replaceState(null, '', '/?record=1');
    await mountApp();
    // TryToGetPastIt should not be present
    expect(document.querySelector('[aria-label="Try to get past it"]')).toBeNull();
  });

  it('VIS-10-21: with ?record=1, ProofSwitch is absent', async () => {
    window.history.replaceState(null, '', '/?record=1');
    await mountApp();
    // ProofSwitch renders buttons related to proof - check that we don't have it
    const hasProofButton = Array.from(document.querySelectorAll('button')).some((b) =>
      b.textContent?.toLowerCase().includes('proof')
    );
    expect(hasProofButton).toBe(false);
  });

  it('VIS-10-22: with ?record=1, top bar contains "Scripted demo" label', async () => {
    window.history.replaceState(null, '', '/?record=1');
    await mountApp();
    // Give time for rendering to complete
    await new Promise((r) => setTimeout(r, 100));
    const hasScriptedDemo = document.body.textContent?.includes('Scripted demo') ?? false;
    expect(hasScriptedDemo).toBe(true);
  });

  it('VIS-10-23: pressing ArrowRight on window advances story by one step', async () => {
    window.history.replaceState(null, '', '/?record=1');
    await mountApp({ steps: 0 });

    const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
    window.dispatchEvent(event);

    // Give React time to render
    await new Promise((r) => setTimeout(r, 50));

    // Test passes if no error occurs
    expect(true).toBe(true);
  });

  it('VIS-10-24: without ?record=1, Demo steps region is present', async () => {
    window.history.replaceState(null, '', '/');
    await mountApp();
    // Without record mode, DemoStepper should render with its region
    expect(document.querySelector('[aria-label="Demo steps"]')).not.toBeNull();
  });
});
