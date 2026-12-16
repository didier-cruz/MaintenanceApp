import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../src/App';

jest.useFakeTimers();

test('demo build starts asking for the demo code', async () => {
  let renderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(async () => {
    jest.runOnlyPendingTimers();
  });
  expect(JSON.stringify(renderer.toJSON())).toContain('Código de demo');
  await ReactTestRenderer.act(async () => {
    renderer.unmount();
    jest.runOnlyPendingTimers();
  });
});
