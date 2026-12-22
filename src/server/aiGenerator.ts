import { GoogleGenAI } from '@google/genai';
import { DEFAULT_DESIGN } from '../lib/templates.ts';
import type { FieldType, FormConfig, FormField, SmartAction } from '../types/pullup.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_FIELD_TYPES = new Set<FieldType>([
  'short_text',
  'long_text',
  'email',
  'phone',
  'multiple_choice',
  'dropdown',
  'checkboxes',
  'date',
  'time',
  'number',
  'slider',
  'rating',
  'location',
  'consent',
]);

export async function generateFormDraftFromPrompt(prompt: string): Promise<{
  category: string;
  config: FormConfig;
}> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Clear, concise title for the form' },
      description: { type: 'string', description: 'Short subtitle explaining the purpose of the form' },
      category: { type: 'string', description: 'One short category label such as Events, Education, Business, Fellowship, or Research' },
      organizationName: { type: 'string', description: 'Name of the host organisation inferred from the prompt' },
      accentColor: { type: 'string', description: 'Valid 6-digit hex accent color matching the tone of the form' },
      backgroundGradientFrom: { type: 'string', description: 'Valid 6-digit hex dark or neutral start gradient color' },
      backgroundGradientTo: { type: 'string', description: 'Valid 6-digit hex end gradient color' },
      welcomeHeadline: { type: 'string' },
      welcomeDescription: { type: 'string' },
      welcomeButtonText: { type: 'string' },
      submitButtonText: { type: 'string' },
      confirmationHeadline: { type: 'string' },
      confirmationMessage: { type: 'string' },
      layoutMode: { type: 'string', enum: ['single', 'multistep'] },
      pageTitles: {
        type: 'array',
        items: { type: 'string' },
      },
      fields: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              enum: [
                'short_text',
                'long_text',
                'email',
                'phone',
                'multiple_choice',
                'dropdown',
                'checkboxes',
                'date',
                'time',
                'number',
                'slider',
                'rating',
                'location',
                'consent',
              ],
            },
            label: { type: 'string' },
            description: { type: 'string' },
            placeholder: { type: 'string' },
            required: { type: 'boolean' },
            pageIndex: { type: 'integer' },
            options: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['type', 'label', 'required', 'pageIndex'],
        },
      },
      suggestedActionLabel: { type: 'string', description: 'Optional CTA button label for the confirmation screen, or empty string' },
      suggestedActionPreset: { type: 'string', enum: ['whatsapp', 'telegram', 'website', 'event_info', 'download'] },
    },
    required: [
      'title',
      'description',
      'category',
      'organizationName',
      'accentColor',
      'backgroundGradientFrom',
      'backgroundGradientTo',
      'welcomeHeadline',
      'welcomeDescription',
      'welcomeButtonText',
      'submitButtonText',
      'confirmationHeadline',
      'confirmationMessage',
      'layoutMode',
      'pageTitles',
      'fields',
    ],
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are an expert form architect for Pull Up, a universal registration and survey builder. Generate a thoughtful, accessible, well-structured registration or survey form draft tailored to the user description. Keep questions practical and concise (6 to 10 fields). Only include options for multiple_choice, dropdown, or checkboxes. Use tasteful, high-contrast colors. Do not invent private URLs.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI generator did not return a form structure. Please try a more detailed prompt.');
  }

  const parsed = JSON.parse(rawText) as {
    title: string;
    description: string;
    category: string;
    organizationName: string;
    accentColor: string;
    backgroundGradientFrom: string;
    backgroundGradientTo: string;
    welcomeHeadline: string;
    welcomeDescription: string;
    welcomeButtonText: string;
    submitButtonText: string;
    confirmationHeadline: string;
    confirmationMessage: string;
    layoutMode: 'single' | 'multistep';
    pageTitles: string[];
    fields: Array<{
      type: string;
      label: string;
      description?: string;
      placeholder?: string;
      required: boolean;
      pageIndex: number;
      options?: string[];
    }>;
    suggestedActionLabel?: string;
    suggestedActionPreset?: SmartAction['preset'];
  };

  const safeHex = (val: string | undefined, fallback: string) =>
    val && /^#[0-9a-f]{6}$/i.test(val.trim()) ? val.trim() : fallback;

  const normalizedFields: FormField[] = parsed.fields.map((f, idx) => {
    const fieldType: FieldType = ALLOWED_FIELD_TYPES.has(f.type as FieldType)
      ? (f.type as FieldType)
      : 'short_text';
    const needsOptions = fieldType === 'multiple_choice' || fieldType === 'dropdown' || fieldType === 'checkboxes';
    return {
      id: `ai_fld_${idx + 1}_${Date.now().toString(36).slice(-4)}`,
      type: fieldType,
      label: f.label || `Question ${idx + 1}`,
      description: f.description || '',
      placeholder: f.placeholder || '',
      required: Boolean(f.required),
      pageIndex: parsed.layoutMode === 'multistep' ? Math.max(0, Math.min(4, f.pageIndex || 0)) : 0,
      width: 'full',
      options: needsOptions
        ? (f.options && f.options.length > 0 ? f.options : ['Option 1', 'Option 2']).map((opt, oi) => ({
            id: `opt_${idx}_${oi}`,
            label: opt,
            value: opt,
          }))
        : undefined,
      validation: fieldType === 'slider' ? { min: 1, max: 10, step: 1 } : undefined,
    };
  });

  const accent = safeHex(parsed.accentColor, '#1E3A8A');
  const bgFrom = safeHex(parsed.backgroundGradientFrom, '#091326');
  const bgTo = safeHex(parsed.backgroundGradientTo, '#162844');

  const smartActions: SmartAction[] = [];
  if (parsed.suggestedActionLabel?.trim()) {
    smartActions.push({
      id: `ai_act_${Date.now().toString(36)}`,
      internalName: parsed.suggestedActionLabel.trim(),
      label: parsed.suggestedActionLabel.trim(),
      destination: '',
      preset: parsed.suggestedActionPreset || 'website',
      placements: ['confirmation'],
      registrationPages: 'all',
      registrationPosition: 'bottom',
      icon:
        parsed.suggestedActionPreset === 'whatsapp'
          ? 'whatsapp'
          : parsed.suggestedActionPreset === 'telegram'
            ? 'telegram'
            : parsed.suggestedActionPreset === 'download'
              ? 'download'
              : 'external-link',
      style: 'filled',
      backgroundColor: parsed.suggestedActionPreset === 'whatsapp' ? '#15803D' : accent,
      textColor: '#FFFFFF',
      fontSize: 15,
      fontWeight: '600',
      borderRadius: 10,
      paddingX: 20,
      paddingY: 12,
      fullWidth: true,
      alignment: 'center',
      hoverEffect: 'lift',
      openInNewTab: true,
      enabled: false, // Left disabled until creator supplies a validated destination URL
      analyticsEnabled: true,
      order: 0,
      helperNote: 'Add your destination link and enable this button before publishing.',
    });
  }

  const maxPage = normalizedFields.reduce((max, f) => Math.max(max, f.pageIndex), 0);
  const pageTitles =
    parsed.pageTitles && parsed.pageTitles.length > maxPage
      ? parsed.pageTitles.slice(0, maxPage + 1)
      : Array.from({ length: maxPage + 1 }, (_, i) => `Step ${i + 1}`);

  return {
    category: parsed.category || 'AI Draft',
    config: {
      title: parsed.title || 'Generated Registration Form',
      description: parsed.description || '',
      welcome: {
        enabled: true,
        eyebrow: parsed.organizationName || 'Registration',
        headline: parsed.welcomeHeadline || parsed.title,
        description: parsed.welcomeDescription || parsed.description,
        buttonText: parsed.welcomeButtonText || 'Get Started',
        showCoverImage: false,
        coverImageUrl: '',
      },
      fields: normalizedFields,
      logicRules: [],
      design: {
        ...DEFAULT_DESIGN,
        organizationName: parsed.organizationName || 'My Organisation',
        accentColor: accent,
        backgroundType: 'gradient',
        backgroundGradientFrom: bgFrom,
        backgroundGradientTo: bgTo,
        submitButtonColor: accent,
        submitButtonText: parsed.submitButtonText || 'Submit',
      },
      confirmation: {
        headline: parsed.confirmationHeadline || 'Thank you!',
        message: parsed.confirmationMessage || 'Your response has been saved successfully.',
        redirectUrl: '',
        redirectDelaySeconds: 0,
        showSubmissionId: true,
        showRestartButton: false,
      },
      behavior: {
        layoutMode: parsed.layoutMode === 'multistep' && maxPage > 0 ? 'multistep' : 'single',
        showProgressBar: true,
        showPrivacyNotice: true,
        privacyNoticeText: 'Your details are stored securely and used solely for this registration.',
        closedMessage: 'This form is currently closed.',
        pageTitles,
        emailNotifications: false,
        notificationEmail: '',
        allowMultipleSubmissions: true,
      },
      smartActions,
      hideAllSmartActions: false,
    },
  };
}
