import { describe, it, expect } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { App } from '../App';

describe('App Map Route Smoke', () => {
  it('mounts EquipmentMapModule when clicking 05 設備分佈', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);
    const root = createRoot(div);
    await act(async () => {
      root.render(React.createElement(React.StrictMode, null, React.createElement(App)));
    });
    const mapBtn = Array.from(div.querySelectorAll('button')).find((b) => b.textContent?.includes('設備分佈'));
    expect(mapBtn).toBeTruthy();
    await act(async () => {
      mapBtn!.click();
    });
    const main = div.querySelector('main');
    console.log('MAIN_CLASS:', main?.className, 'CHILDREN:', main?.childNodes.length, 'HTML:', main?.innerHTML.slice(0, 300));
    expect(main?.childNodes.length).toBeGreaterThan(0);
    root.unmount();
    div.remove();
  });
});
