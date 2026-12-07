import {
  computeJitteredNextPollDate,
  extractCsrfTokenFromJsessionId,
  extractLinkedInVanitySlug,
  formatProxyHostDisplay,
  normalizeLinkedInProfileUrl,
  parseVoyagerConversationsResponse,
  parseVoyagerEventsResponse,
  parseVoyagerMeResponse,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

describe('linkedin-voyager.utils', () => {
  describe('extractCsrfTokenFromJsessionId', () => {
    it('strips surrounding double quotes and whitespace', () => {
      expect(extractCsrfTokenFromJsessionId(' "ajax:1234567890" ')).toBe(
        'ajax:1234567890',
      );
      expect(extractCsrfTokenFromJsessionId('ajax:999')).toBe('ajax:999');
    });
  });

  describe('extractLinkedInVanitySlug & normalizeLinkedInProfileUrl', () => {
    it('normalizes full URLs, trailing slashes, query params, and bare handles', () => {
      expect(
        extractLinkedInVanitySlug('https://www.linkedin.com/in/Jane-Doe/?trk=1'),
      ).toBe('jane-doe');
      expect(extractLinkedInVanitySlug('linkedin.com/in/john.smith/')).toBe(
        'john.smith',
      );
      expect(
        normalizeLinkedInProfileUrl('https://linkedin.com/in/Jane-Doe/'),
      ).toBe('https://www.linkedin.com/in/jane-doe');
      expect(normalizeLinkedInProfileUrl('john-doe')).toBe(
        'https://www.linkedin.com/in/john-doe',
      );
    });
  });

  describe('formatProxyHostDisplay', () => {
    it('masks credentials and displays only protocol, host, and port', () => {
      expect(
        formatProxyHostDisplay('http://secretUser:secretPass@proxy.corp.io:8080'),
      ).toBe('http://proxy.corp.io:8080');
    });
  });

  describe('computeJitteredNextPollDate', () => {
    it('applies +/-25% jitter around the configured interval', () => {
      const baseTime = 1_700_000_000_000;
      const minNext = computeJitteredNextPollDate(10, () => 0, baseTime);
      const maxNext = computeJitteredNextPollDate(10, () => 1, baseTime);

      expect(minNext.getTime() - baseTime).toBe(7.5 * 60_000);
      expect(maxNext.getTime() - baseTime).toBe(12.5 * 60_000);
    });
  });

  describe('Voyager response parsers', () => {
    it('parses /me response into normalized LinkedInProfile', () => {
      const profile = parseVoyagerMeResponse({
        miniProfile: {
          entityUrn: 'urn:li:fs_miniProfile:ACoAAA123',
          publicIdentifier: 'Ada-Lovelace',
          firstName: 'Ada',
          lastName: 'Lovelace',
        },
      });

      expect(profile).toEqual({
        memberUrn: 'urn:li:fs_miniProfile:ACoAAA123',
        publicIdentifier: 'Ada-Lovelace',
        fullName: 'Ada Lovelace',
        profileUrl: 'https://www.linkedin.com/in/ada-lovelace',
      });
    });

    it('parses conversations and events with sender/recipient split', () => {
      const conversations = parseVoyagerConversationsResponse({
        elements: [
          {
            entityUrn: 'urn:li:fs_conversation:2-abc',
            lastActivityAt: 1_700_000_100_000,
            participants: [
              {
                'com.linkedin.voyager.messaging.MessagingMember': {
                  miniProfile: {
                    entityUrn: 'urn:li:fs_miniProfile:me',
                    publicIdentifier: 'me-user',
                    firstName: 'Me',
                    lastName: 'User',
                  },
                },
              },
              {
                'com.linkedin.voyager.messaging.MessagingMember': {
                  miniProfile: {
                    entityUrn: 'urn:li:fs_miniProfile:them',
                    publicIdentifier: 'them-user',
                    firstName: 'Them',
                    lastName: 'Contact',
                  },
                },
              },
            ],
          },
        ],
      });

      expect(conversations).toHaveLength(1);
      expect(conversations[0].participants).toHaveLength(2);

      const messages = parseVoyagerEventsResponse(
        {
          elements: [
            {
              entityUrn: 'urn:li:fs_event:1',
              createdAt: 1_700_000_100_000,
              from: {
                'com.linkedin.voyager.messaging.MessagingMember': {
                  miniProfile: {
                    entityUrn: 'urn:li:fs_miniProfile:them',
                    publicIdentifier: 'them-user',
                    firstName: 'Them',
                    lastName: 'Contact',
                  },
                },
              },
              eventContent: {
                'com.linkedin.voyager.messaging.event.MessageEvent': {
                  attributedBody: { text: 'Hello from LinkedIn!' },
                },
              },
            },
          ],
        },
        conversations[0].conversationUrn,
        conversations[0].participants,
      );

      expect(messages).toHaveLength(1);
      expect(messages[0].text).toBe('Hello from LinkedIn!');
      expect(messages[0].sender.profileUrl).toBe(
        'https://www.linkedin.com/in/them-user',
      );
      expect(messages[0].recipients).toHaveLength(1);
      expect(messages[0].recipients[0].profileUrl).toBe(
        'https://www.linkedin.com/in/me-user',
      );
    });
  });
});
