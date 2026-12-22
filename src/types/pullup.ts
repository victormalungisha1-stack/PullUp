export type FormStatus = 'draft' | 'published' | 'paused' | 'closed' | 'archived';

export type WorkspaceRole = 'owner' | 'editor' | 'response_manager' | 'viewer';

export type FieldType =
  | 'short_text'
  | 'long_text'
  | 'email'
  | 'phone'
  | 'multiple_choice'
  | 'dropdown'
  | 'checkboxes'
  | 'date'
  | 'time'
  | 'number'
  | 'slider'
  | 'rating'
  | 'file_upload'
  | 'location'
  | 'consent'
  | 'image_choice'
  | 'section';

export interface FieldOption {
  id: string;
  label: string;
  value: string;
  imageUrl?: string;
}

export interface FieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  pattern?: string;
  errorMessage?: string;
  maxFileSizeMb?: number;
  allowedFileTypes?: string;
}

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  description?: string;
  placeholder?: string;
  required: boolean;
  pageIndex: number; // 0-based page/step for multi-step forms
  options?: FieldOption[];
  validation?: FieldValidation;
  width?: 'full' | 'half';
  labelPlacement?: 'top' | 'floating' | 'left';
  customAccent?: string;
}

export type LogicOperator = 'equals' | 'not_equals' | 'contains' | 'is_filled' | 'is_empty' | 'greater_than' | 'less_than';

export type LogicAction = 'show' | 'hide' | 'require' | 'jump_to_page';

export interface ConditionalRule {
  id: string;
  sourceFieldId: string;
  operator: LogicOperator;
  value: string;
  action: LogicAction;
  targetFieldId?: string;
  targetPageIndex?: number;
}

export type SmartActionPlacement = 'welcome' | 'registration' | 'confirmation';

export type SmartActionPreset =
  | 'whatsapp'
  | 'telegram'
  | 'website'
  | 'event_info'
  | 'payment'
  | 'download'
  | 'custom';

export type SmartActionIcon =
  | 'whatsapp'
  | 'telegram'
  | 'external-link'
  | 'download'
  | 'globe'
  | 'calendar'
  | 'phone'
  | 'mail'
  | 'heart'
  | 'credit-card'
  | 'file-text'
  | 'users'
  | 'none';

export type SmartActionStyle = 'filled' | 'outline' | 'text' | 'theme';

export interface SmartAction {
  id: string;
  internalName: string;
  label: string;
  destination: string;
  preset: SmartActionPreset;
  placements: SmartActionPlacement[]; // Empty array = "None / Do not display"
  registrationPages?: number[] | 'all'; // Advanced Mode: specific pages during registration
  registrationPosition?: 'top' | 'bottom'; // Advanced Mode
  icon: SmartActionIcon;
  style: SmartActionStyle;
  backgroundColor: string;
  textColor: string;
  fontSize: number; // px
  fontWeight: '400' | '500' | '600' | '700';
  borderRadius: number; // px
  paddingX: number; // px
  paddingY: number; // px
  fullWidth: boolean;
  alignment: 'left' | 'center' | 'right';
  hoverEffect: 'none' | 'lift' | 'glow' | 'scale';
  openInNewTab: boolean;
  enabled: boolean;
  analyticsEnabled: boolean;
  order: number;
  helperNote?: string;
}

export interface DesignSettings {
  themePresetId: string;
  // Branding
  organizationName: string;
  logoUrl: string;
  accentColor: string;
  secondaryColor: string;
  // Background
  backgroundType: 'solid' | 'gradient' | 'image';
  backgroundColor: string;
  backgroundGradientFrom: string;
  backgroundGradientTo: string;
  backgroundGradientAngle: number;
  backgroundImageUrl: string;
  backgroundPosition: 'center' | 'top' | 'bottom';
  backgroundBlur: number; // 0-30 px
  backgroundOpacity: number; // 0-100 %
  overlayDarkness: number; // 0-80 %
  overlayColor: string;
  // Form card
  cardMaxWidth: number; // 480-920 px
  cardPadding: number; // 8-48 px
  cardRadius: number; // 0-40 px
  cardBackgroundColor: string;
  cardOpacity: number; // 40-100 %
  cardBorderColor: string;
  cardBorderWidth: number; // 0-3 px
  cardShadowIntensity: number; // 0-100 %
  cardGlassEffect: boolean;
  // Typography
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'Manrope' | 'Outfit' | 'Playfair Display' | 'Fraunces' | 'Lora';
  headingSize: number; // 18-48 px
  bodySize: number; // 14-24 px
  headingWeight: '500' | '600' | '700';
  textColor: string;
  mutedTextColor: string;
  textAlign: 'left' | 'center';
  lineHeight: number; // 1.2 - 1.9
  letterSpacing: number; // -0.04 - 0.08 em
  // Inputs
  inputShape: 'rounded' | 'square' | 'pill';
  inputBorderColor: string;
  inputBackgroundColor: string;
  inputSpacing: number; // 12-32 px
  labelPlacement: 'top' | 'left';
  // Buttons
  submitButtonText: string;
  submitButtonColor: string;
  submitButtonTextColor: string;
  submitButtonRadius: number; // 0-40 px
  submitButtonSize: 'sm' | 'md' | 'lg';
  submitButtonFullWidth: boolean;
  // Motion
  animationStyle: 'none' | 'fade' | 'slide' | 'scale';
  animationDuration: number; // 0-1000 ms
  floatingAccent: boolean;
  completionConfetti: boolean;
}

export interface WelcomeScreenSettings {
  enabled: boolean;
  eyebrow: string;
  headline: string;
  description: string;
  buttonText: string;
  showCoverImage: boolean;
  coverImageUrl: string;
}

export interface ConfirmationSettings {
  headline: string;
  message: string;
  redirectUrl: string;
  redirectDelaySeconds: number;
  showSubmissionId: boolean;
  showRestartButton: boolean;
}

export interface FormBehaviorSettings {
  layoutMode: 'single' | 'multistep';
  showProgressBar: boolean;
  showPrivacyNotice: boolean;
  privacyNoticeText: string;
  closedMessage: string;
  pageTitles: string[];
  emailNotifications: boolean;
  notificationEmail: string;
  allowMultipleSubmissions: boolean;
}

export interface FormConfig {
  title: string;
  description: string;
  welcome: WelcomeScreenSettings;
  fields: FormField[];
  logicRules: ConditionalRule[];
  design: DesignSettings;
  confirmation: ConfirmationSettings;
  behavior: FormBehaviorSettings;
  smartActions: SmartAction[];
  hideAllSmartActions: boolean;
}

export interface FormRecord {
  id: number;
  workspaceId: number;
  slug: string;
  title: string;
  description: string;
  category: string;
  status: FormStatus;
  draftConfig: FormConfig;
  publishedVersionId: number | null;
  publishedVersionNumber: number;
  responseLimit: number | null;
  deadlineAt: string | null;
  responseCount: number;
  hasUnpublishedChanges: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FormVersionRecord {
  id: number;
  formId: number;
  versionNumber: number;
  publishedAt: string;
  note: string | null;
  publishedByEmail?: string | null;
}

export interface FormResponseRecord {
  id: number;
  formId: number;
  versionNumber: number;
  answers: Record<string, unknown>;
  respondentName: string | null;
  respondentEmail: string | null;
  submittedAt: string;
}

export interface WorkspaceSummary {
  id: number;
  name: string;
  slug: string;
  role: WorkspaceRole;
  ownerId: number;
  createdAt: string;
}

export interface BrandKitRecord {
  id: number;
  workspaceId: number;
  name: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  fontFamily: DesignSettings['fontFamily'];
  backgroundJson: {
    backgroundType: DesignSettings['backgroundType'];
    backgroundGradientFrom: string;
    backgroundGradientTo: string;
    backgroundGradientAngle: number;
    backgroundImageUrl: string;
  };
  createdAt: string;
}

export interface FormAnalytics {
  totalResponses: number;
  responsesLast7Days: number;
  dailyTrend: Array<{ date: string; count: number }>;
  fieldSummaries: Array<{
    fieldId: string;
    label: string;
    type: FieldType;
    answeredCount: number;
    options?: Array<{ label: string; count: number; percentage: number }>;
    averageRating?: number;
  }>;
  smartActionStats: Array<{
    actionId: string;
    internalName: string;
    label: string;
    placements: SmartActionPlacement[];
    analyticsEnabled: boolean;
    clicks: number;
    ctr: number | null; // clicks / totalResponses where applicable
    byPlacement: Record<string, number>;
  }>;
}

export interface PublicFormPayload {
  slug: string;
  status: FormStatus;
  versionNumber: number;
  isOpen: boolean;
  closedReason?: 'paused' | 'closed' | 'deadline' | 'limit' | 'unpublished';
  closedMessage: string;
  deadlineAt: string | null;
  responseLimit: number | null;
  remainingSpots: number | null;
  config: Omit<FormConfig, 'smartActions'> & {
    smartActions: Array<Omit<SmartAction, 'internalName'>>;
  };
}

export interface StarterTemplate {
  id: string;
  name: string;
  category: string;
  summary: string;
  heroImage?: string;
  accentPreview: string;
  config: FormConfig;
}
