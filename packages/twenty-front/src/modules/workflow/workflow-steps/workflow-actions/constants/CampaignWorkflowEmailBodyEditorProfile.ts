import { HtmlDocumentNode } from '@/advanced-text-editor/extensions/blocks/HtmlDocumentNode';
import { HtmlNode } from '@/advanced-text-editor/extensions/blocks/HtmlNode';
import { TemplateVariableWithFallbackTag } from '@/advanced-text-editor/extensions/variable-tag/TemplateVariableWithFallbackTag';
import { type AdvancedTextEditorProfile } from '@/advanced-text-editor/types/AdvancedTextEditorProfile';
import { buildFullRichTextExtensions } from '@/advanced-text-editor/utils/buildFullRichTextExtensions';
import { WORKFLOW_EMAIL_BODY_EDITOR_PROFILE } from '@/workflow/workflow-steps/workflow-actions/constants/WorkflowEmailBodyEditorProfile';

export const CAMPAIGN_WORKFLOW_EMAIL_BODY_EDITOR_PROFILE = {
  ...WORKFLOW_EMAIL_BODY_EDITOR_PROFILE,
  buildExtensions: (context) => [
    ...buildFullRichTextExtensions(context),
    TemplateVariableWithFallbackTag,
    HtmlNode.configure({ isInlineEditable: true, defaultHtml: '' }),
    HtmlDocumentNode.configure({ isInlineEditable: true, defaultHtml: '' }),
  ],
} satisfies AdvancedTextEditorProfile;
