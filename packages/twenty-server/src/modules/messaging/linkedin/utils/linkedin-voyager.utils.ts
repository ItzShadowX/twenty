import { isNonEmptyString } from '@sniptt/guards';
import { FieldMetadataType } from 'twenty-shared/types';
import { isDefined, isPlainObject } from 'twenty-shared/utils';

import { canonicalizePersonHandle } from 'src/modules/match-participant/person-handle-field/utils/canonicalize-person-handle.util';
import { LINKEDIN_PROFILE_URL_PREFIX } from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import { safeDecodeURIComponent } from 'src/modules/messaging/linkedin/utils/linkedin-proxy-validation.util';
import {
  type LinkedInConversationSummary,
  type LinkedInMessageAttachment,
  type LinkedInParticipantInfo,
  type LinkedInProfile,
  type LinkedInVoyagerMessage,
} from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';

export const isOpaqueLinkedInMemberUrl = (profileUrl: string): boolean => {
  const slug = extractLinkedInVanitySlug(profileUrl);

  if (!isDefined(slug)) {
    return false;
  }

  // LinkedIn opaque member IDs start with ACoAA (case-insensitive after URL normalization) and are ~35+ chars
  return /^acoaa[a-z0-9_-]{20,}$/i.test(slug);
};

export const extractCsrfTokenFromJsessionId = (jsessionId: string): string =>
  jsessionId.trim().replace(/^"+|"+$/g, '');

export const toLinkedInMailboxUrn = (memberUrn: string): string => {
  const trimmed = memberUrn.trim();

  if (trimmed.startsWith('urn:li:fs_miniProfile:')) {
    return trimmed.replace('urn:li:fs_miniProfile:', 'urn:li:fsd_profile:');
  }

  return trimmed;
};

export const encodeRestLiParam = (value: string): string =>
  encodeURIComponent(value).replace(/\(/g, '%28').replace(/\)/g, '%29');

const NON_VANITY_PLACEHOLDERS = new Set([
  'none',
  'null',
  'undefined',
  'na',
  'n.a.',
]);

const DOMAIN_LIKE_SUFFIX_PATTERN =
  /\.(com|org|net|io|co|ai|edu|gov|dev|app|me|us|uk|de|fr|ca|au|in)$/i;

export const extractLinkedInVanitySlug = (
  urlOrHandle: string,
): string | null => {
  const trimmed = urlOrHandle.trim();

  if (!isNonEmptyString(trimmed)) {
    return null;
  }

  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    trimmed.includes('/') ||
    /linkedin\.com/i.test(trimmed);

  if (looksLikeUrl) {
    let parsed: URL;

    try {
      parsed = new URL(
        /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`,
      );
    } catch {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase();

    if (hostname !== 'linkedin.com' && !hostname.endsWith('.linkedin.com')) {
      return null;
    }

    const pathMatch = parsed.pathname.match(/^\/in\/([^/?#]+)/i);

    if (!isDefined(pathMatch) || !isNonEmptyString(pathMatch[1])) {
      return null;
    }

    const decoded = safeDecodeURIComponent(pathMatch[1]);

    if (!isDefined(decoded) || !isNonEmptyString(decoded.trim())) {
      return null;
    }

    return decoded.trim().toLowerCase();
  }

  if (
    /^[a-zA-Z0-9._%-]+$/.test(trimmed) &&
    !DOMAIN_LIKE_SUFFIX_PATTERN.test(trimmed) &&
    !NON_VANITY_PLACEHOLDERS.has(trimmed.toLowerCase())
  ) {
    const decoded = safeDecodeURIComponent(trimmed);

    if (!isDefined(decoded) || !isNonEmptyString(decoded.trim())) {
      return null;
    }

    return decoded.trim().toLowerCase();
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

export const canonicalizeLinkedInParticipantHandle = (
  publicIdentifierOrUrl: string,
): string => {
  const normalized = normalizeLinkedInProfileUrl(publicIdentifierOrUrl);

  return (
    canonicalizePersonHandle({
      type: FieldMetadataType.LINKS,
      value: normalized,
    }) ?? normalized
  );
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

const getAttributedText = (value: unknown): string | null => {
  if (typeof value === 'string' && isNonEmptyString(value.trim())) {
    return value.trim();
  }

  if (isPlainObject(value)) {
    return getStringField(value, 'text');
  }

  return null;
};

const extractMiniProfile = (raw: unknown): LinkedInParticipantInfo | null => {
  if (!isPlainObject(raw)) {
    return null;
  }

  // Handle voyagerMessagingGraphQL MessagingParticipant shape
  if (isPlainObject(raw.participantType)) {
    const participantType = raw.participantType;
    const hostIdentityUrn =
      getStringField(raw, 'hostIdentityUrn') ??
      getStringField(raw, 'backendUrn') ??
      getStringField(raw, 'entityUrn');

    if (isPlainObject(participantType.member)) {
      const member = participantType.member;
      const firstName = getAttributedText(member.firstName) ?? '';
      const lastName = getAttributedText(member.lastName) ?? '';
      const fullName = `${firstName} ${lastName}`.trim();
      const rawProfileUrl = getStringField(member, 'profileUrl');
      const resolvedUrn = hostIdentityUrn ?? rawProfileUrl ?? '';

      if (!isNonEmptyString(resolvedUrn)) {
        return null;
      }

      const profileUrl = isDefined(rawProfileUrl)
        ? normalizeLinkedInProfileUrl(rawProfileUrl)
        : resolvedUrn;

      return {
        urn: toLinkedInMailboxUrn(resolvedUrn),
        name: isNonEmptyString(fullName) ? fullName : profileUrl,
        profileUrl,
      };
    }

    if (isPlainObject(participantType.organization)) {
      const org = participantType.organization;
      const orgName = getAttributedText(org.name) ?? 'LinkedIn Organization';
      const orgUrl =
        getStringField(org, 'pageUrl') ?? hostIdentityUrn ?? orgName;

      return {
        urn: hostIdentityUrn ?? orgUrl,
        name: orgName,
        profileUrl: orgUrl,
      };
    }
  }

  const nestedMiniProfile = isPlainObject(raw.miniProfile)
    ? raw.miniProfile
    : isPlainObject(raw['com.linkedin.voyager.messaging.MessagingMember']) &&
        isPlainObject(
          (
            raw['com.linkedin.voyager.messaging.MessagingMember'] as Record<
              string,
              unknown
            >
          ).miniProfile,
        )
      ? ((
          raw['com.linkedin.voyager.messaging.MessagingMember'] as Record<
            string,
            unknown
          >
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
            isNonEmptyString(getStringField(item, 'publicIdentifier') ?? ''),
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

  const graphData = isPlainObject(data.data) ? data.data : null;
  const bySyncToken =
    isDefined(graphData) &&
    isPlainObject(graphData.messengerConversationsBySyncToken)
      ? graphData.messengerConversationsBySyncToken
      : isDefined(graphData) &&
          isPlainObject(graphData.messengerConversationsByCategoryQuery)
        ? graphData.messengerConversationsByCategoryQuery
        : null;

  const elements =
    isDefined(bySyncToken) && Array.isArray(bySyncToken.elements)
      ? bySyncToken.elements
      : Array.isArray(data.elements)
        ? data.elements
        : [];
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

    const rawParticipants = Array.isArray(element.conversationParticipants)
      ? element.conversationParticipants
      : Array.isArray(element.participants)
        ? element.participants
        : [];
    const participants: LinkedInParticipantInfo[] = [];

    for (const rawParticipant of rawParticipants) {
      const parsed = extractMiniProfile(rawParticipant);

      if (isDefined(parsed)) {
        participants.push(parsed);
      }
    }

    const embeddedMessages =
      isPlainObject(element.messages) &&
      Array.isArray(element.messages.elements)
        ? parseVoyagerEventsResponse(
            { elements: element.messages.elements },
            conversationUrn,
            participants,
          )
        : [];

    conversations.push({
      conversationUrn,
      lastActivityAtMs,
      participants,
      embeddedMessages,
    });
  }

  return conversations;
};

const extractAttachmentsAndFallbackText = (
  record: Record<string, unknown>,
): {
  attachments: LinkedInMessageAttachment[];
  fallbackText: string | null;
} => {
  const attachments: LinkedInMessageAttachment[] = [];
  const fallbackLabels: string[] = [];

  const rawAttachments = Array.isArray(record.attachments)
    ? record.attachments
    : [];

  for (const item of rawAttachments) {
    if (!isPlainObject(item)) {
      continue;
    }

    const name = getStringField(item, 'name') ?? 'LinkedIn attachment';
    const mediaType = getStringField(item, 'mediaType') ?? '';
    const refUrl =
      getStringField(item, 'url') ??
      (isPlainObject(item.reference)
        ? getStringField(item.reference, 'string')
        : null);

    if (isDefined(refUrl)) {
      attachments.push({ filename: name, path: refUrl });
    }

    if (mediaType.startsWith('image/')) {
      fallbackLabels.push(`[Image: ${name}]`);
    } else if (mediaType.startsWith('audio/')) {
      fallbackLabels.push(`[Voice message]`);
    } else {
      fallbackLabels.push(`[Attachment: ${name}]`);
    }
  }

  const renderContentUnions = Array.isArray(record.renderContentUnions)
    ? record.renderContentUnions
    : [];

  for (const union of renderContentUnions) {
    if (!isPlainObject(union)) {
      continue;
    }

    if (isPlainObject(union.file)) {
      const fileName = getStringField(union.file, 'name') ?? 'Document';
      const fileUrl = getStringField(union.file, 'url');

      if (isDefined(fileUrl)) {
        attachments.push({ filename: fileName, path: fileUrl });
      }
      fallbackLabels.push(`[Document: ${fileName}]`);
    } else if (isPlainObject(union.media) || isPlainObject(union.image)) {
      const mediaObj = (
        isPlainObject(union.media) ? union.media : union.image
      ) as Record<string, unknown>;
      const mediaUrl =
        getStringField(mediaObj, 'url') ?? getStringField(mediaObj, 'rootUrl');

      if (isDefined(mediaUrl)) {
        attachments.push({ filename: 'image', path: mediaUrl });
      }
      fallbackLabels.push('[Image attachment]');
    } else if (isPlainObject(union.audio)) {
      const audioUrl = getStringField(union.audio, 'url');

      if (isDefined(audioUrl)) {
        attachments.push({ filename: 'voice-message.mp4', path: audioUrl });
      }
      fallbackLabels.push('[Voice message]');
    } else if (isPlainObject(union.video)) {
      fallbackLabels.push('[Video attachment]');
    } else if (
      isPlainObject(union.repostedFeedUpdate) ||
      isPlainObject(union.externalMedia) ||
      isPlainObject(union.share)
    ) {
      const sharedObj = (
        isPlainObject(union.repostedFeedUpdate)
          ? union.repostedFeedUpdate
          : isPlainObject(union.externalMedia)
            ? union.externalMedia
            : union.share
      ) as Record<string, unknown>;
      const shareUrl =
        getStringField(sharedObj, 'url') ??
        getStringField(sharedObj, 'navigationUrl');

      fallbackLabels.push(
        isDefined(shareUrl) ? `[Shared link: ${shareUrl}]` : '[Shared post]',
      );
    } else if (Object.keys(union).length > 0) {
      fallbackLabels.push('[Attachment]');
    }
  }

  return {
    attachments,
    fallbackText: fallbackLabels.length > 0 ? fallbackLabels.join(' ') : null,
  };
};

export const parseVoyagerEventsResponse = (
  data: unknown,
  conversationUrn: string,
  conversationParticipants: LinkedInParticipantInfo[],
): LinkedInVoyagerMessage[] => {
  if (!isPlainObject(data)) {
    return [];
  }

  const graphData = isPlainObject(data.data) ? data.data : null;
  const bySyncToken =
    isDefined(graphData) &&
    isPlainObject(graphData.messengerMessagesBySyncToken)
      ? graphData.messengerMessagesBySyncToken
      : null;

  const elements =
    isDefined(bySyncToken) && Array.isArray(bySyncToken.elements)
      ? bySyncToken.elements
      : Array.isArray(data.elements)
        ? data.elements
        : [];
  const messages: LinkedInVoyagerMessage[] = [];

  for (const element of elements) {
    if (!isPlainObject(element)) {
      continue;
    }

    const externalId =
      getStringField(element, 'backendUrn') ??
      getStringField(element, 'entityUrn');

    if (!isDefined(externalId)) {
      continue;
    }

    // Handle voyagerMessagingGraphQL Message shape
    if (isPlainObject(element.body) || isDefined(element.deliveredAt)) {
      const { attachments, fallbackText } =
        extractAttachmentsAndFallbackText(element);
      const rawText =
        getAttributedText(element.body) ??
        getStringField(element, 'renderContentFallbackText') ??
        '';
      const text = isNonEmptyString(rawText)
        ? isDefined(fallbackText) && attachments.length > 0
          ? `${rawText}\n${fallbackText}`
          : rawText
        : (fallbackText ?? '');

      if (!isNonEmptyString(text)) {
        continue;
      }

      const sender =
        extractMiniProfile(element.sender) ?? extractMiniProfile(element.actor);

      if (!isDefined(sender)) {
        continue;
      }

      const createdAtMs =
        typeof element.deliveredAt === 'number' && element.deliveredAt > 0
          ? element.deliveredAt
          : Date.now();
      const hasRealDeliveredAt =
        typeof element.deliveredAt === 'number' && element.deliveredAt > 0;

      const recipients = conversationParticipants.filter(
        (participant) =>
          toLinkedInMailboxUrn(participant.urn) !==
            toLinkedInMailboxUrn(sender.urn) &&
          participant.profileUrl !== sender.profileUrl,
      );

      messages.push({
        externalId,
        conversationUrn,
        sender,
        recipients,
        text,
        createdAtMs,
        ...(!hasRealDeliveredAt ? { hasSyntheticTimestamp: true } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
      });

      continue;
    }

    const createdAtMs =
      typeof element.createdAt === 'number' ? element.createdAt : 0;
    const eventContent = isPlainObject(element.eventContent)
      ? element.eventContent
      : null;

    if (!isDefined(eventContent)) {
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
    const { attachments, fallbackText } =
      extractAttachmentsAndFallbackText(messageEvent);
    const rawText =
      (isDefined(attributedBody)
        ? getStringField(attributedBody, 'text')
        : null) ??
      getStringField(messageEvent, 'body') ??
      '';
    const text = isNonEmptyString(rawText) ? rawText : (fallbackText ?? '');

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
      ...(createdAtMs <= 0 ? { hasSyntheticTimestamp: true } : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
    });
  }

  return messages;
};

const normalizeLinkedInConversationUrn = (
  rawUrn: string,
  mailboxUrn: string,
): string => {
  if (rawUrn.startsWith('urn:li:msg_conversation:')) {
    return rawUrn;
  }

  const threadMatch = rawUrn.match(/^urn:li:messagingThread:(.+)$/);

  if (threadMatch && isNonEmptyString(threadMatch[1])) {
    return `urn:li:msg_conversation:(${mailboxUrn},${threadMatch[1]})`;
  }

  return rawUrn;
};

export const parseVoyagerCreateMessageResponse = (
  data: unknown,
  mailboxUrn: string,
  originToken: string,
): {
  conversationUrn: string;
  externalId: string;
  createdAtMs: number;
  usedFallbackConversationUrn: boolean;
  usedFallbackExternalId: boolean;
} => {
  const root = isPlainObject(data) ? data : null;
  const nestedData =
    isDefined(root) && isPlainObject(root.data) ? root.data : null;
  const value =
    isDefined(nestedData) && isPlainObject(nestedData.value)
      ? nestedData.value
      : isDefined(root) && isPlainObject(root.value)
        ? root.value
        : (nestedData ?? root);

  const included =
    isDefined(root) && Array.isArray(root.included)
      ? root.included.filter(isPlainObject)
      : [];

  const includedMessage = included.find((item) => {
    const entityUrn = getStringField(item, 'entityUrn') ?? '';
    const backendUrn = getStringField(item, 'backendUrn') ?? '';

    return (
      entityUrn.startsWith('urn:li:msg_message:') ||
      backendUrn.startsWith('urn:li:messagingMessage:')
    );
  });

  const includedConversation = included.find((item) => {
    const entityUrn = getStringField(item, 'entityUrn') ?? '';

    return entityUrn.startsWith('urn:li:msg_conversation:');
  });

  const rawConversationUrn =
    (isDefined(value)
      ? (getStringField(value, 'conversationUrn') ??
        getStringField(value, '*conversation') ??
        getStringField(value, 'backendConversationUrn'))
      : null) ??
    (isDefined(includedMessage)
      ? (getStringField(includedMessage, 'conversationUrn') ??
        getStringField(includedMessage, '*conversation') ??
        getStringField(includedMessage, 'backendConversationUrn'))
      : null) ??
    (isDefined(includedConversation)
      ? (getStringField(includedConversation, 'entityUrn') ??
        getStringField(includedConversation, 'backendUrn'))
      : null);

  const rawExternalId =
    (isDefined(value)
      ? (getStringField(value, 'backendEventUrn') ??
        getStringField(value, 'backendUrn') ??
        getStringField(value, 'eventUrn') ??
        getStringField(value, 'entityUrn'))
      : null) ??
    (isDefined(includedMessage)
      ? (getStringField(includedMessage, 'backendUrn') ??
        getStringField(includedMessage, 'entityUrn'))
      : null);

  const rawCreatedAt =
    (isDefined(value) && typeof value.createdAt === 'number'
      ? value.createdAt
      : null) ??
    (isDefined(value) && typeof value.deliveredAt === 'number'
      ? value.deliveredAt
      : null) ??
    (isDefined(includedMessage) &&
    typeof includedMessage.deliveredAt === 'number'
      ? includedMessage.deliveredAt
      : null);

  return {
    conversationUrn: isDefined(rawConversationUrn)
      ? normalizeLinkedInConversationUrn(rawConversationUrn, mailboxUrn)
      : `urn:li:msg_conversation:(${mailboxUrn},${originToken})`,
    externalId: isDefined(rawExternalId)
      ? rawExternalId
      : `linkedin-sent:${originToken}`,
    createdAtMs: isDefined(rawCreatedAt) ? rawCreatedAt : Date.now(),
    usedFallbackConversationUrn: !isDefined(rawConversationUrn),
    usedFallbackExternalId: !isDefined(rawExternalId),
  };
};
