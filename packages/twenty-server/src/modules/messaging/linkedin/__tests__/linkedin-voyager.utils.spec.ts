import {
  canonicalizeLinkedInParticipantHandle,
  computeJitteredNextPollDate,
  encodeRestLiParam,
  extractCsrfTokenFromJsessionId,
  extractLinkedInVanitySlug,
  formatProxyHostDisplay,
  isOpaqueLinkedInMemberUrl,
  normalizeLinkedInProfileUrl,
  parseVoyagerConversationsResponse,
  parseVoyagerEventsResponse,
  parseVoyagerMeResponse,
  toLinkedInMailboxUrn,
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
        extractLinkedInVanitySlug(
          'https://www.linkedin.com/in/Jane-Doe/?trk=1',
        ),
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
      expect(
        canonicalizeLinkedInParticipantHandle(
          'https://www.linkedin.com/in/Jane-Doe/?trk=1',
        ),
      ).toBe('linkedin.com/in/jane-doe');
      expect(
        extractLinkedInVanitySlug('https://evil-linkedin.com/in/foo'),
      ).toBeNull();
      expect(
        extractLinkedInVanitySlug('https://linkedin.com/in/jane%2'),
      ).toBeNull();
      expect(extractLinkedInVanitySlug('100%')).toBeNull();
      expect(extractLinkedInVanitySlug('example.com')).toBeNull();
      expect(extractLinkedInVanitySlug('none')).toBeNull();
    });
  });

  describe('formatProxyHostDisplay', () => {
    it('masks credentials and displays only protocol, host, and port', () => {
      expect(
        formatProxyHostDisplay(
          'http://secretUser:secretPass@proxy.corp.io:8080',
        ),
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

    it('parses voyagerMessagingGraphQL conversations and messages shapes', () => {
      expect(toLinkedInMailboxUrn('urn:li:fs_miniProfile:ACoAA123')).toBe(
        'urn:li:fsd_profile:ACoAA123',
      );
      expect(encodeRestLiParam('urn:li:msg_conversation:(a,b)')).toContain(
        '%28a%2Cb%29',
      );

      const conversations = parseVoyagerConversationsResponse({
        data: {
          messengerConversationsBySyncToken: {
            elements: [
              {
                entityUrn:
                  'urn:li:msg_conversation:(urn:li:fsd_profile:ACoAA1,2-xyz)',
                lastActivityAt: 1_796_486_862_239,
                conversationParticipants: [
                  {
                    hostIdentityUrn: 'urn:li:fsd_profile:ACoAA1',
                    participantType: {
                      member: {
                        profileUrl: 'https://www.linkedin.com/in/me-user',
                        firstName: { text: 'Me' },
                        lastName: { text: 'User' },
                      },
                    },
                  },
                  {
                    hostIdentityUrn: 'urn:li:fsd_profile:ACoAA2',
                    participantType: {
                      member: {
                        profileUrl: 'https://www.linkedin.com/in/other-user',
                        firstName: { text: 'Other' },
                        lastName: { text: 'Person' },
                      },
                    },
                  },
                ],
              },
            ],
          },
        },
      });

      expect(conversations).toHaveLength(1);
      expect(conversations[0].participants).toHaveLength(2);

      const messages = parseVoyagerEventsResponse(
        {
          data: {
            messengerMessagesBySyncToken: {
              elements: [
                {
                  entityUrn: 'urn:li:msg_message:(urn:li:fsd_profile:ACoAA1,1)',
                  backendUrn: 'urn:li:messagingMessage:2-msg1',
                  deliveredAt: 1_796_486_862_239,
                  body: { text: 'GraphQL LinkedIn DM' },
                  sender: {
                    hostIdentityUrn: 'urn:li:fsd_profile:ACoAA2',
                    participantType: {
                      member: {
                        profileUrl: 'https://www.linkedin.com/in/other-user',
                        firstName: { text: 'Other' },
                        lastName: { text: 'Person' },
                      },
                    },
                  },
                },
              ],
            },
          },
        },
        conversations[0].conversationUrn,
        conversations[0].participants,
      );

      expect(messages).toHaveLength(1);
      expect(messages[0].externalId).toBe('urn:li:messagingMessage:2-msg1');
      expect(messages[0].text).toBe('GraphQL LinkedIn DM');
      expect(messages[0].sender.name).toBe('Other Person');
      expect(messages[0].recipients).toHaveLength(1);
      expect(messages[0].recipients[0].profileUrl).toBe(
        'https://www.linkedin.com/in/me-user',
      );
    });

    it('detects opaque LinkedIn member URLs vs vanity profile URLs', () => {
      expect(
        isOpaqueLinkedInMemberUrl(
          'https://www.linkedin.com/in/acoaagkolfyb2w_6jlny8gkm58-fuy66orwimqc',
        ),
      ).toBe(true);
      expect(
        isOpaqueLinkedInMemberUrl(
          'https://www.linkedin.com/in/clarovix-video-editor-50632a412',
        ),
      ).toBe(false);
    });

    it('preserves attachment-only and shared-post messages with fallback text', () => {
      const participants = [
        {
          urn: 'urn:li:fsd_profile:ACoAA1',
          name: 'Me',
          profileUrl: 'https://www.linkedin.com/in/me-user',
        },
        {
          urn: 'urn:li:fsd_profile:ACoAA2',
          name: 'Other',
          profileUrl: 'https://www.linkedin.com/in/other-user',
        },
      ];

      const messages = parseVoyagerEventsResponse(
        {
          data: {
            messengerMessagesBySyncToken: {
              elements: [
                {
                  backendUrn: 'urn:li:messagingMessage:2-doc1',
                  deliveredAt: 1_796_486_862_500,
                  body: { text: '' },
                  renderContentUnions: [
                    {
                      file: {
                        name: 'proposal.pdf',
                        url: 'https://media.licdn.com/dms/document/proposal.pdf',
                      },
                    },
                  ],
                  sender: {
                    hostIdentityUrn: 'urn:li:fsd_profile:ACoAA2',
                    participantType: {
                      member: {
                        profileUrl: 'https://www.linkedin.com/in/other-user',
                        firstName: { text: 'Other' },
                        lastName: { text: 'Person' },
                      },
                    },
                  },
                },
                {
                  backendUrn: 'urn:li:messagingMessage:2-share1',
                  deliveredAt: 1_796_486_863_000,
                  body: { text: '' },
                  renderContentUnions: [
                    {
                      repostedFeedUpdate: {
                        url: 'https://www.linkedin.com/feed/update/urn:li:activity:123',
                      },
                    },
                  ],
                  sender: {
                    hostIdentityUrn: 'urn:li:fsd_profile:ACoAA2',
                    participantType: {
                      member: {
                        profileUrl: 'https://www.linkedin.com/in/other-user',
                        firstName: { text: 'Other' },
                        lastName: { text: 'Person' },
                      },
                    },
                  },
                },
              ],
            },
          },
        },
        'urn:li:msg_conversation:(urn:li:fsd_profile:ACoAA1,2-conv1)',
        participants,
      );

      expect(messages).toHaveLength(2);
      expect(messages[0].text).toBe('[Document: proposal.pdf]');
      expect(messages[0].attachments).toEqual([
        {
          filename: 'proposal.pdf',
          path: 'https://media.licdn.com/dms/document/proposal.pdf',
        },
      ]);
      expect(messages[1].text).toBe(
        '[Shared link: https://www.linkedin.com/feed/update/urn:li:activity:123]',
      );
    });
  });
});
