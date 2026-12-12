import { formatKey, key } from '../engine/key';
import { selectCurrentKey, useKeyStore } from './keyStore';

describe('keyStore', () => {
  beforeEach(() => {
    useKeyStore.setState({ chosen: null, detected: null });
  });

  it('uses the chosen key, else the detected one, else C major', () => {
    expect(formatKey(selectCurrentKey(useKeyStore.getState()))).toBe('C major');
    useKeyStore.getState().setDetected(key('E', 'major'));
    expect(formatKey(selectCurrentKey(useKeyStore.getState()))).toBe('E major');
    useKeyStore.getState().setChosen(key('f', 'minor'));
    expect(formatKey(selectCurrentKey(useKeyStore.getState()))).toBe('f minor');
  });
});
