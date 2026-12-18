export type DeliveryStatusReportRecipient = {
  finalRecipient: string;
  action: string;
  status: string;
  diagnosticCode: string | null;
};

export type DeliveryStatusReport = {
  originalEnvelopeId: string | null;
  originalMessageId: string | null;
  recipients: DeliveryStatusReportRecipient[];
};
