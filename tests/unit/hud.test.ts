import { describe, it, expect } from 'vitest';
import { createHud, update } from '../../src/hud';
import { createRunState } from '../../src/state';

let writes = 0;

class FakeEl {
  classes = new Set<string>();
  children: FakeEl[] = [];
  listeners: Record<string, ((e: Event) => void)[]> = {};
  ownerDocument: { createElement: () => FakeEl } | undefined;
  private _text = '';
  style: Record<string, string>;
  classList = {
    add: (c: string) => void this.classes.add(c),
    toggle: (c: string, on: boolean) => {
      if (on) this.classes.add(c);
      else this.classes.delete(c);
    },
  };

  constructor() {
    const store: Record<string, string> = {};
    this.style = new Proxy(store, {
      set(t, k, v) {
        writes++;
        t[k as string] = v as string;
        return true;
      },
    });
  }
  get textContent(): string {
    return this._text;
  }
  set textContent(v: string) {
    writes++;
    this._text = v;
  }
  appendChild(c: FakeEl): FakeEl {
    this.children.push(c);
    return c;
  }
  addEventListener(type: string, fn: (e: Event) => void): void {
    (this.listeners[type] ??= []).push(fn);
  }
  find(cls: string): FakeEl[] {
    const out: FakeEl[] = [];
    if (this.classes.has(cls)) out.push(this);
    for (const c of this.children) out.push(...c.find(cls));
    return out;
  }
}

function makeRoot(): FakeEl {
  const root = new FakeEl();
  const doc = { createElement: () => new FakeEl() };
  root.ownerDocument = doc;
  return root;
}

function setup(onAction: () => void = () => {}) {
  const root = makeRoot();
  const hud = createHud(root as unknown as HTMLElement, onAction);
  return { root, hud };
}

describe('HUD structure', () => {
  it('has gauge with Sweet_Spot and red Red_Zone, plus readouts and flashes', () => {
    const { root } = setup();
    const gauge = root.find('hud-gauge')[0];
    expect(gauge).toBeDefined();
    expect(gauge.find('hud-sweet')).toHaveLength(1);
    expect(gauge.find('hud-red')).toHaveLength(1);
    expect(gauge.find('hud-needle')).toHaveLength(1);
    expect(root.find('hud-stat').length).toBeGreaterThanOrEqual(3);
    expect(root.find('hud-flash-perfect')).toHaveLength(1);
    expect(root.find('hud-flash-overheat')).toHaveLength(1);
  });

  it('has speed, timer and coal readouts with labels', () => {
    const { hud } = setup();
    expect(hud.nodes.speed).toBeDefined();
    expect(hud.nodes.timer).toBeDefined();
    expect(hud.nodes.coal).toBeDefined();
    expect(hud.nodes.timer.textContent).toMatch(/^\d+:\d\d$/);
  });

  it('ACTION button exists and pointerdown calls onAction', () => {
    let calls = 0;
    const { root, hud } = setup(() => calls++);
    const btn = hud.actionButton as unknown as FakeEl;
    expect(root.children).toContain(btn);
    expect(btn.textContent).toBe('ACTION');
    btn.listeners['pointerdown'][0]({ preventDefault() {} } as unknown as Event);
    expect(calls).toBe(1);
  });
});

describe('HUD panels', () => {
  it('shows title panel on boot (phase menu) and hides game-over', () => {
    const { hud } = setup();
    update(0.016, createRunState(), hud);
    expect(hud.nodes.menu.style.display).toBe('block');
    expect(hud.nodes.gameOver.style.display).toBe('none');
  });

  it('shows game-over panel with distance/perfect/coal/high score when done', () => {
    const { hud } = setup();
    const s = createRunState();
    s.phase = 'done';
    s.distanceTraveled = 1234.4;
    s.perfectCount = 7;
    s.coal = 12;
    s.highScore = 2000;
    update(0.016, s, hud);
    expect(hud.nodes.gameOver.style.display).toBe('block');
    expect(hud.nodes.menu.style.display).toBe('none');
    expect(hud.nodes.goDistance.textContent).toBe('1234');
    expect(hud.nodes.goPerfect.textContent).toBe('7');
    expect(hud.nodes.goCoal.textContent).toBe('12');
    expect(hud.nodes.goHigh.textContent).toBe('2000');
  });
});

describe('HUD update guards', () => {
  it('performs no DOM writes when RunState is unchanged', () => {
    const { hud } = setup();
    const s = createRunState();
    s.phase = 'racing';
    s.speed = 42.2;
    s.needle = 0.55;
    s.coal = 3;
    s.timeRemaining = 61.5;
    update(0.016, s, hud);
    const before = writes;
    update(0.016, s, hud);
    update(0.016, s, hud);
    expect(writes).toBe(before);
  });

  it('performs no DOM writes in done phase when unchanged', () => {
    const { hud } = setup();
    const s = createRunState();
    s.phase = 'done';
    s.distanceTraveled = 500;
    s.perfectCount = 2;
    s.coal = 4;
    s.highScore = 900;
    update(0.016, s, hud);
    const before = writes;
    update(0.016, s, hud);
    expect(writes).toBe(before);
  });
});
