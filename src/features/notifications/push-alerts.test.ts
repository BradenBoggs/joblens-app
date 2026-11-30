import { alertTarget } from './push-alerts';

jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn() }));
jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => null }));

describe('alertTarget', () => {
  it('reads where a push opens', () => {
    expect(
      alertTarget({ screen: 'chat', project_id: 'P1', message_id: 'M1', notification_id: 'N1' }),
    ).toEqual({
      screen: 'chat',
      project_id: 'P1',
      notification_id: 'N1',
    });
    expect(alertTarget({ screen: 'media', project_id: 'P1', session_id: 'S1' })).toMatchObject({
      screen: 'media',
      project_id: 'P1',
    });
    expect(
      alertTarget({ screen: 'support', url: 'https://app.joblens.io/support/1' }),
    ).toMatchObject({
      screen: 'support',
      url: 'https://app.joblens.io/support/1',
    });
  });

  it('ignores pushes it does not understand', () => {
    expect(alertTarget(null)).toBeNull();
    expect(alertTarget({ screen: 'chat' })).toBeNull();
    expect(alertTarget({ screen: 'billing', project_id: 'P1' })).toBeNull();
  });
});
