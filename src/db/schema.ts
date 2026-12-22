import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { DesignSettings, FormConfig, WorkspaceRole } from '../types/pullup.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workspaces = pgTable('workspaces', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').$type<WorkspaceRole>().notNull().default('viewer'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('workspace_members_ws_email_idx').on(table.workspaceId, table.email),
  ],
);

export const brandKits = pgTable('brand_kits', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  logoUrl: text('logo_url').notNull().default(''),
  primaryColor: text('primary_color').notNull().default('#1E3A8A'),
  secondaryColor: text('secondary_color').notNull().default('#0F172A'),
  backgroundColor: text('background_color').notNull().default('#0B1220'),
  fontFamily: text('font_family').$type<DesignSettings['fontFamily']>().notNull().default('Plus Jakarta Sans'),
  backgroundJson: jsonb('background_json')
    .$type<{
      backgroundType: DesignSettings['backgroundType'];
      backgroundGradientFrom: string;
      backgroundGradientTo: string;
      backgroundGradientAngle: number;
      backgroundImageUrl: string;
    }>()
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const forms = pgTable(
  'forms',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('General'),
    status: text('status').notNull().default('draft'),
    draftConfigJson: jsonb('draft_config_json').$type<FormConfig>().notNull(),
    publishedVersionId: integer('published_version_id'),
    publishedVersionNumber: integer('published_version_number').notNull().default(0),
    responseLimit: integer('response_limit'),
    deadlineAt: timestamp('deadline_at'),
    responseCount: integer('response_count').notNull().default(0),
    hasUnpublishedChanges: boolean('has_unpublished_changes').notNull().default(false),
    createdById: integer('created_by_id')
      .references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('forms_workspace_idx').on(table.workspaceId),
    index('forms_slug_idx').on(table.slug),
  ],
);

export const formVersions = pgTable(
  'form_versions',
  {
    id: serial('id').primaryKey(),
    formId: integer('form_id')
      .references(() => forms.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: integer('version_number').notNull(),
    snapshotJson: jsonb('snapshot_json').$type<FormConfig>().notNull(),
    note: text('note'),
    publishedById: integer('published_by_id').references(() => users.id, { onDelete: 'set null' }),
    publishedAt: timestamp('published_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('form_versions_form_ver_idx').on(table.formId, table.versionNumber),
  ],
);

export const responses = pgTable(
  'responses',
  {
    id: serial('id').primaryKey(),
    formId: integer('form_id')
      .references(() => forms.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: integer('version_number').notNull().default(1),
    answersJson: jsonb('answers_json').$type<Record<string, unknown>>().notNull(),
    respondentName: text('respondent_name'),
    respondentEmail: text('respondent_email'),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  },
  (table) => [index('responses_form_idx').on(table.formId, table.submittedAt)],
);

export const smartActionClicks = pgTable(
  'smart_action_clicks',
  {
    id: serial('id').primaryKey(),
    formId: integer('form_id')
      .references(() => forms.id, { onDelete: 'cascade' })
      .notNull(),
    actionId: text('action_id').notNull(),
    placement: text('placement').notNull(),
    clickedAt: timestamp('clicked_at').defaultNow().notNull(),
  },
  (table) => [index('smart_action_clicks_form_idx').on(table.formId, table.actionId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    formId: integer('form_id').references(() => forms.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_workspace_idx').on(table.workspaceId)],
);

export const uploadedAssets = pgTable(
  'uploaded_assets',
  {
    id: serial('id').primaryKey(),
    workspaceId: integer('workspace_id')
      .references(() => workspaces.id, { onDelete: 'cascade' })
      .notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    dataBase64: text('data_base64').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('uploaded_assets_workspace_idx').on(table.workspaceId)],
);

export const workspacesRelations = relations(workspaces, ({ one, many }) => ({
  owner: one(users, { fields: [workspaces.ownerId], references: [users.id] }),
  members: many(workspaceMembers),
  forms: many(forms),
  brandKits: many(brandKits),
}));

export const formsRelations = relations(forms, ({ one, many }) => ({
  workspace: one(workspaces, { fields: [forms.workspaceId], references: [workspaces.id] }),
  versions: many(formVersions),
  responses: many(responses),
}));
