import { isNonEmptyString } from '@sniptt/guards';
import { isDefined, isPlainObject } from 'twenty-shared/utils';

import { LINKEDIN_PROFILE_URL_PREFIX } from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import {
  type LinkedInConversationSummary,
  type LinkedInParticipantInfo,
  type LinkedInProfile,
  type LinkedInVoyagerMessage,
} from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';

export const extractCsrfTokenFromJsessionId = (jsessionId: string): string =>
  jsessionId.trim().replace(/^"+|"+$/g, '');

export const extractLinkedInVanitySlug = (
  urlOrHandle: string,
): string | null => {
  const trimmed = urlOrHandle.trim();

  if (!isNonEmptyString(trimmed)) {
    return null;
  }

  const match = trimmed.match(
    /(?:https?:\/\/)?(?:[\w-]+\.)?linkedin\.com\/in\/([^/?#]+)/i,
  );

  if (isDefined(match) && isNonEmptyString(match[1])) {
    return decodeURIComponent(match[1]).trim().toLowerCase();
  }

  if (/^[a-zA-Z0-9._%-]+$/.test(trimmed)) {
    return decodeURIComponent(trimmed).trim().toLowerCase();
  }

  return null;
};

export const normalizeLinkedInProfileUrl = (
  publicIdentifierOrUrl: string,
): string => {
  const vanitySlug = extractLinkedInVanitySlug(publicIdentifierOrUrl);

  if (isDefined(vanitySlug)) {
    return `${LINKEDIN_PROFILE_URL_PREFIX}${vanitySlug}`;
  }

  return publicIdentifierOrUrl.trim().toLowerCase();
};

export const formatProxyHostDisplay = (proxyUrl: string): string => {
  const parsed = new URL(proxyUrl);
  const portSuffix = isNonEmptyString(parsed.port) ? `:${parsed.port}` : '';

  return `${parsed.protocol}//${parsed.hostname}${portSuffix}`;
};

export const computeJitteredNextPollDate = (
  pollIntervalMinutes: number,
  random: () => number = Math.random,
  nowMs: number = Date.now(),
): Date => {
  const baseMs = pollIntervalMinutes * 60_000;
  // +/-25% jitter keeps polling intervals human-like instead of fixed cron ticks
  const jitterMultiplier = 0.75 + random() * 0.5;

  return new Date(nowMs + Math.round(baseMs * jitterMultiplier));
};

const getStringField = (
  record: Record<string, unknown>,
  key: string,
): string | null => {
  const value = record[key];

  return typeof value === 'string' && isNonEmptyString(value.trim())
    ? value.trim()
    : null;
};

const extractMiniProfile = (
  raw: unknown,
): LinkedInParticipantInfo | null => {
  if (!isPlainObject(raw)) {
    return null;
  }

  const nestedMiniProfile = isPlainObject(raw.miniProfile)
    ? raw.miniProfile
    : isPlainObject(
          raw['com.linkedin.voyager.messaging.MessagingMember'],
        ) &&
        isPlainObject(
          (
            raw[
              'com.linkedin.voyager.messaging.MessagingMember'
            ] as Record<string, unknown>
          ).miniProfile,
        )
      ? ((
          raw[
            'com.linkedin.voyager.messaging.MessagingMember'
          ] as Record<string, unknown>
        ).miniProfile as Record<string, unknown>)
      : raw;

  const urn =
    getStringField(nestedMiniProfile, 'entityUrn') ??
    getStringField(nestedMiniProfile, 'dashEntityUrn') ??
    getStringField(raw, 'entityUrn');

  const publicIdentifier = getStringField(
    nestedMiniProfile,
    'publicIdentifier',
  );

  if (!isDefined(urn) && !isDefined(publicIdentifier)) {
    return null;
  }

  const firstName = getStringField(nestedMiniProfile, 'firstName') ?? '';
  const lastName = getStringField(nestedMiniProfile, 'lastName') ?? '';
  const fullName = `${firstName} ${lastName}`.trim();

  const resolvedUrn = urn ?? `urn:li:member:${publicIdentifier}`;
  const profileUrl = isDefined(publicIdentifier)
    ? normalizeLinkedInProfileUrl(publicIdentifier)
    : resolvedUrn;

  return {
    urn: resolvedUrn,
    name: isNonEmptyString(fullName)
      ? fullName
      : (publicIdentifier ?? resolvedUrn),
    profileUrl,
  };
};

export const parseVoyagerMeResponse = (data: unknown): LinkedInProfile => {
  if (!isPlainObject(data)) {
    throw new Error('Unexpected LinkedIn /me response format');
  }

  const miniProfile = isPlainObject(data.miniProfile)
    ? data.miniProfile
    : Array.isArray(data.included)
      ? data.included.find(
          (item) =>
            isPlainObject(item) &&
            isNonEmptyString(
              getStringField(item, 'publicIdentifier') ?? '',
            ),
        )
      : data;

  const participant = extractMiniProfile(miniProfile);

  if (!isDefined(participant)) {
    throw new Error('Could not extract member profile from LinkedIn /me');
  }

  const publicIdentifier =
    (isPlainObject(miniProfile)
      ? getStringField(miniProfile, 'publicIdentifier')
      : null) ?? extractLinkedInVanitySlug(participant.profileUrl);

  if (!isDefined(publicIdentifier)) {
    throw new Error('LinkedIn profile missing publicIdentifier');
  }

  return {
    memberUrn: participant.urn,
    publicIdentifier,
    fullName: participant.name,
    profileUrl: normalizeLinkedInProfileUrl(publicIdentifier),
  };
};

export const parseVoyagerConversationsResponse = (
  data: unknown,
): LinkedInConversationSummary[] => {
  if (!isPlainObject(data)) {
    return [];
  }

  const elements = Array.isArray(data.elements) ? data.elements : [];
  const conversations: LinkedInConversationSummary[] = [];

  for (const element of elements) {
    if (!isPlainObject(element)) {
      continue;
    }

    const conversationUrn = getStringField(element, 'entityUrn');

    if (!isDefined(conversationUrn)) {
      continue;
    }

    const lastActivityAtMs =
      typeof element.lastActivityAt === 'number' ? element.lastActivityAt : 0;

    const rawParticipants = Array.isArray(element.participants)
      ? element.participants
      : [];
    const participants: LinkedInParticipantInfo[] = [];

    for (const rawParticipant of rawParticipants) {
      const parsed = extractMiniProfile(rawParticipant);

      if (isDefined(parsed)) {
        participants.push(parsed);
      }
    }

    conversations.push({
      conversationUrn,
      lastActivityAtMs,
      participants,
    });
  }

  return conversations;
};

export const parseVoyagerEventsResponse = (
  data: unknown,
  conversationUrn: string,
  conversationParticipants: LinkedInParticipantInfo[],
): LinkedInVoyagerMessage[] => {
  if (!isPlainObject(data)) {
    return [];
  }

  const elements = Array.isArray(data.elements) ? data.elements : [];
  const messages: LinkedInVoyagerMessage[] = [];

  for (const element of elements) {
    if (!isPlainObject(element)) {
      continue;
    }

    const externalId = getStringField(element, 'entityUrn');
    const createdAtMs =
      typeof element.createdAt === 'number' ? element.createdAt : 0;
    const eventContent = isPlainObject(element.eventContent)
      ? element.eventContent
      : null;

    if (!isDefined(externalId) || !isDefined(eventContent)) {
      continue;
    }

    const messageEvent = isPlainObject(
      eventContent['com.linkedin.voyager.messaging.event.MessageEvent'],
    )
      ? (eventContent[
          'com.linkedin.voyager.messaging.event.MessageEvent'
        ] as Record<string, unknown>)
      : eventContent;

    const attributedBody = isPlainObject(messageEvent.attributedBody)
      ? messageEvent.attributedBody
      : null;
    const text =
      (isDefined(attributedBody)
        ? getStringField(attributedBody, 'text')
        : null) ??
      getStringField(messageEvent, 'body') ??
      '';

    if (!isNonEmptyString(text)) {
      continue;
    }

    const sender = extractMiniProfile(element.from);

    if (!isDefined(sender)) {
      continue;
    }

    const recipients = conversationParticipants.filter(
      (participant) =>
        participant.urn !== sender.urn &&
        participant.profileUrl !== sender.profileUrl,
    );

    messages.push({
      externalId,
      conversationUrn,
      sender,
      recipients,
      text,
      createdAtMs: createdAtMs > 0 ? createdAtMs : Date.now(),
    });
  }

  return messages;
};
