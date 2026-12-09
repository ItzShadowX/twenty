export enum CommunicationChannelKind {
  EMAIL = 'EMAIL',
  LINKEDIN = 'LINKEDIN',
  WHATSAPP = 'WHATSAPP',
  CALLS = 'CALLS',
}

export enum CommunicationRotationStrategy {
  ROUND_ROBIN = 'ROUND_ROBIN',
  LEAST_USED_TODAY = 'LEAST_USED_TODAY',
}

export enum CommunicationRotationStickyScope {
  RECIPIENT = 'RECIPIENT',
  COMPANY_DOMAIN = 'COMPANY_DOMAIN',
}
