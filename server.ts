import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  brandKits,
  formVersions,
  forms,
  responses,
  smartActionClicks,
  uploadedAssets,
  users,
  workspaceMembers,
  workspaces,
} from './src/db/schema.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  canEditForms,
  canManageResponses,
  canViewWorkspace,
  computeFormAnalytics,
  generateUniqueFormSlug,
  generateUniqueWorkspaceSlug,
  getUserWorkspaceRole,
  getWorkspacesForUser,
  listWorkspaceForms,
  logAuditEvent,
  mapFormRow,
  syncUserAndDefaultWorkspace,
} from './src/server/dbService.ts';
import { generateFormDraftFromPrompt } from './src/server/aiGenerator.ts';
import {
  detectLogicCycles,
  escapeCsvCell,
  sanitizeSpreadsheetCell,
  validateAnswersForConfig,
  validateSmartActionUrl,
  validateSmartActionsForPublish,
} from './src/lib/validation.ts';
import { createBlankFormConfig, STARTER_TEMPLATES } from './src/lib/templates.ts';
import type { FormConfig, PublicFormPayload, SmartActionPlacement, WorkspaceRole } from './src/types/pullup.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Simple per-IP in-memory rate limit for public submissions
const submitRateMap = new Map<string, { count: number; resetAt: number }>();
function checkPublicRateLimit(key: string, maxPerMin = 25): boolean {
  const now = Date.now();
  const entry = submitRateMap.get(key);
  if (!entry || now > entry.resetAt) {
    submitRateMap.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMin) return false;
  entry.count++;
  return true;
}

async function resolveCurrentUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = (req.user!.email ?? '').toLowerCase();
  const displayName = (req.user!.name as string | undefined) ?? undefined;
  const photoUrl = (req.user!.picture as string | undefined) ?? undefined;
  return syncUserAndDefaultWorkspace({ uid, email, displayName, photoUrl });
}

// ==========================================
// PUBLIC RESPONDENT ENDPOINTS (No Auth)
// ==========================================

app.get('/api/public/forms/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug).trim().toLowerCase();
    const [formRow] = await db.select().from(forms).where(eq(forms.slug, slug)).limit(1);
    if (!formRow) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    if (!formRow.publishedVersionId) {
      res.status(404).json({ error: 'This form has not been published yet.' });
      return;
    }

    const [versionRow] = await db
      .select()
      .from(formVersions)
      .where(eq(formVersions.id, formRow.publishedVersionId))
      .limit(1);

    if (!versionRow) {
      res.status(404).json({ error: 'Published version not found.' });
      return;
    }

    const now = new Date();
    let isOpen = true;
    let closedReason: PublicFormPayload['closedReason'];

    if (formRow.status === 'paused') {
      isOpen = false;
      closedReason = 'paused';
    } else if (formRow.status === 'closed' || formRow.status === 'archived') {
      isOpen = false;
      closedReason = 'closed';
    } else if (formRow.status === 'draft') {
      isOpen = false;
      closedReason = 'unpublished';
    } else if (formRow.deadlineAt && now > formRow.deadlineAt) {
      isOpen = false;
      closedReason = 'deadline';
    } else if (formRow.responseLimit !== null && formRow.responseCount >= formRow.responseLimit) {
      isOpen = false;
      closedReason = 'limit';
    }

    const snapshot = versionRow.snapshotJson;
    // Strip private internal names & disabled/invalid Smart Actions from public payload
    const publicActions = snapshot.hideAllSmartActions
      ? []
      : snapshot.smartActions
          .filter((a) => a.enabled && a.placements.length > 0 && validateSmartActionUrl(a.destination).valid)
          .sort((a, b) => a.order - b.order)
          .map(({ internalName: _omit, ...rest }) => rest);

    const payload: PublicFormPayload = {
      slug: formRow.slug,
      status: formRow.status as PublicFormPayload['status'],
      versionNumber: versionRow.versionNumber,
      isOpen,
      closedReason,
      closedMessage:
        snapshot.behavior.closedMessage ||
        'This form is currently closed and not accepting new responses.',
      deadlineAt: formRow.deadlineAt ? formRow.deadlineAt.toISOString() : null,
      responseLimit: formRow.responseLimit,
      remainingSpots:
        formRow.responseLimit !== null
          ? Math.max(0, formRow.responseLimit - formRow.responseCount)
          : null,
      config: {
        ...snapshot,
        smartActions: publicActions,
      },
    };

    res.json(payload);
  } catch (error) {
    console.error('Public form load error:', error);
    res.status(500).json({ error: 'Unable to load form right now.' });
  }
});

app.post('/api/public/forms/:slug/submit', async (req, res) => {
  try {
    const ipKey = `${req.ip}:${req.params.slug}`;
    if (!checkPublicRateLimit(ipKey)) {
      res.status(429).json({ error: 'Too many submissions. Please wait a minute and try again.' });
      return;
    }

    const slug = String(req.params.slug).trim().toLowerCase();
    const answers = req.body?.answers;
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      res.status(400).json({ error: 'Invalid submission payload.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      // Lock the form row so concurrent submissions enforce response limits transactionally
      const [formRow] = await tx
        .select()
        .from(forms)
        .where(eq(forms.slug, slug))
        .for('update');

      if (!formRow || !formRow.publishedVersionId) {
        return { ok: false as const, status: 404, error: 'This form is not available.' };
      }

      if (formRow.status !== 'published') {
        return {
          ok: false as const,
          status: 403,
          error: formRow.status === 'paused' ? 'This form is temporarily paused.' : 'This form is closed.',
        };
      }

      if (formRow.deadlineAt && new Date() > formRow.deadlineAt) {
        return { ok: false as const, status: 403, error: 'The registration deadline has passed.' };
      }

      if (formRow.responseLimit !== null && formRow.responseCount >= formRow.responseLimit) {
        return { ok: false as const, status: 403, error: 'This form has reached its response limit.' };
      }

      const [versionRow] = await tx
        .select()
        .from(formVersions)
        .where(eq(formVersions.id, formRow.publishedVersionId))
        .limit(1);

      if (!versionRow) {
        return { ok: false as const, status: 404, error: 'Published form version not found.' };
      }

      const fieldErrors = validateAnswersForConfig(versionRow.snapshotJson, answers);
      if (Object.keys(fieldErrors).length > 0) {
        return {
          ok: false as const,
          status: 422,
          error: 'Please review the highlighted fields before submitting.',
          fieldErrors,
        };
      }

      // Extract optional respondent summary name/email for easy dashboard browsing
      let respondentName: string | null = null;
      let respondentEmail: string | null = null;
      for (const f of versionRow.snapshotJson.fields) {
        const val = answers[f.id];
        if (!val || typeof val !== 'string') continue;
        if (!respondentEmail && f.type === 'email') respondentEmail = val.trim();
        if (!respondentName && f.type === 'short_text' && /name/i.test(f.label)) respondentName = val.trim();
      }

      const [saved] = await tx
        .insert(responses)
        .values({
          formId: formRow.id,
          versionNumber: versionRow.versionNumber,
          answersJson: answers,
          respondentName,
          respondentEmail,
        })
        .returning({ id: responses.id, submittedAt: responses.submittedAt });

      await tx
        .update(forms)
        .set({ responseCount: sql`${forms.responseCount} + 1` })
        .where(eq(forms.id, formRow.id));

      return {
        ok: true as const,
        responseId: saved.id,
        submittedAt: saved.submittedAt.toISOString(),
        versionNumber: versionRow.versionNumber,
      };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error, fieldErrors: result.fieldErrors });
      return;
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('Public submission failed:', error);
    res.status(500).json({ error: 'We could not save your response. Please try again.' });
  }
});

// Privacy-minimized aggregate click counter (no IP, cookies, or personal identifiers stored)
app.post('/api/public/forms/:slug/actions/:actionId/click', async (req, res) => {
  try {
    const slug = String(req.params.slug).trim().toLowerCase();
    const actionId = String(req.params.actionId).trim();
    const placement = String(req.body?.placement || 'confirmation') as SmartActionPlacement;

    if (!['welcome', 'registration', 'confirmation'].includes(placement)) {
      res.status(400).json({ error: 'Invalid placement.' });
      return;
    }

    const [formRow] = await db.select().from(forms).where(eq(forms.slug, slug)).limit(1);
    if (!formRow || !formRow.publishedVersionId) {
      res.status(404).json({ ok: false });
      return;
    }

    const [ver] = await db
      .select()
      .from(formVersions)
      .where(eq(formVersions.id, formRow.publishedVersionId))
      .limit(1);

    const action = ver?.snapshotJson.smartActions.find((a) => a.id === actionId);
    if (!action || !action.enabled || !action.analyticsEnabled || ver?.snapshotJson.hideAllSmartActions) {
      res.json({ ok: true, tracked: false });
      return;
    }

    await db.insert(smartActionClicks).values({
      formId: formRow.id,
      actionId,
      placement,
    });

    res.json({ ok: true, tracked: true });
  } catch (error) {
    console.error('Smart Action click tracking failed:', error);
    res.status(500).json({ ok: false });
  }
});

// ==========================================
// AUTHENTICATED CREATOR ENDPOINTS
// ==========================================

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user, workspaces: wsList } = await resolveCurrentUser(req);
    res.json({ user, workspaces: wsList });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: 'Failed to load account.' });
  }
});

app.post('/api/workspaces', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const parsed = z.object({ name: z.string().trim().min(2).max(80) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a workspace name (2–80 characters).' });
      return;
    }

    const slug = await generateUniqueWorkspaceSlug(parsed.data.name);
    const [ws] = await db
      .insert(workspaces)
      .values({ name: parsed.data.name, slug, ownerId: user.id })
      .returning();

    await db.insert(workspaceMembers).values({
      workspaceId: ws.id,
      userId: user.id,
      email: user.email,
      role: 'owner',
    });

    await logAuditEvent({
      workspaceId: ws.id,
      userId: user.id,
      action: 'workspace.created',
      details: { name: ws.name },
    });

    const allWs = await getWorkspacesForUser(user.id, user.email);
    res.status(201).json({ workspace: ws, workspaces: allWs });
  } catch (error) {
    console.error('POST /api/workspaces failed:', error);
    res.status(500).json({ error: 'Failed to create workspace.' });
  }
});

app.get('/api/workspaces/:wsId/members', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (!canViewWorkspace(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const members = await db
      .select({
        id: workspaceMembers.id,
        email: workspaceMembers.email,
        role: workspaceMembers.role,
        createdAt: workspaceMembers.createdAt,
        displayName: users.displayName,
      })
      .from(workspaceMembers)
      .leftJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, wsId))
      .orderBy(workspaceMembers.createdAt);

    res.json({ members, currentRole: role });
  } catch (error) {
    console.error('GET members failed:', error);
    res.status(500).json({ error: 'Failed to load workspace members.' });
  }
});

app.post('/api/workspaces/:wsId/members', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (role !== 'owner') {
      res.status(403).json({ error: 'Only workspace owners can invite collaborators.' });
      return;
    }

    const parsed = z
      .object({
        email: z.string().trim().email().max(120),
        role: z.enum(['editor', 'response_manager', 'viewer']),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid email and role.' });
      return;
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const [existingUser] = await db.select().from(users).where(eq(users.email, emailNormalized)).limit(1);

    const [member] = await db
      .insert(workspaceMembers)
      .values({
        workspaceId: wsId,
        userId: existingUser?.id ?? null,
        email: emailNormalized,
        role: parsed.data.role as WorkspaceRole,
      })
      .onConflictDoUpdate({
        target: [workspaceMembers.workspaceId, workspaceMembers.email],
        set: { role: parsed.data.role as WorkspaceRole },
      })
      .returning();

    await logAuditEvent({
      workspaceId: wsId,
      userId: user.id,
      action: 'member.invited',
      details: { email: emailNormalized, role: parsed.data.role },
    });

    res.status(201).json({ member });
  } catch (error) {
    console.error('POST member failed:', error);
    res.status(500).json({ error: 'Failed to add member.' });
  }
});

app.delete('/api/workspaces/:wsId/members/:memberId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const memberId = Number(req.params.memberId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (role !== 'owner') {
      res.status(403).json({ error: 'Only workspace owners can remove collaborators.' });
      return;
    }

    const [target] = await db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.workspaceId, wsId)))
      .limit(1);

    if (!target || target.role === 'owner') {
      res.status(400).json({ error: 'Cannot remove the workspace owner.' });
      return;
    }

    await db.delete(workspaceMembers).where(eq(workspaceMembers.id, memberId));
    await logAuditEvent({
      workspaceId: wsId,
      userId: user.id,
      action: 'member.removed',
      details: { email: target.email },
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE member failed:', error);
    res.status(500).json({ error: 'Failed to remove member.' });
  }
});

// Brand Kits
app.get('/api/workspaces/:wsId/brand-kits', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (!canViewWorkspace(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const rows = await db
      .select()
      .from(brandKits)
      .where(eq(brandKits.workspaceId, wsId))
      .orderBy(desc(brandKits.createdAt));

    res.json({ brandKits: rows });
  } catch (error) {
    console.error('GET brand-kits failed:', error);
    res.status(500).json({ error: 'Failed to load brand kits.' });
  }
});

app.post('/api/workspaces/:wsId/brand-kits', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'Only owners and editors can save brand kits.' });
      return;
    }

    const parsed = z
      .object({
        name: z.string().trim().min(1).max(80),
        logoUrl: z.string().max(400).default(''),
        primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        fontFamily: z.string().max(60),
        backgroundJson: z.object({
          backgroundType: z.enum(['solid', 'gradient', 'image']),
          backgroundGradientFrom: z.string(),
          backgroundGradientTo: z.string(),
          backgroundGradientAngle: z.number(),
          backgroundImageUrl: z.string(),
        }),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid brand kit details.' });
      return;
    }

    const [kit] = await db
      .insert(brandKits)
      .values({
        workspaceId: wsId,
        name: parsed.data.name,
        logoUrl: parsed.data.logoUrl,
        primaryColor: parsed.data.primaryColor,
        secondaryColor: parsed.data.secondaryColor,
        backgroundColor: parsed.data.backgroundColor,
        fontFamily: parsed.data.fontFamily as 'Plus Jakarta Sans',
        backgroundJson: parsed.data.backgroundJson,
      })
      .returning();

    res.status(201).json({ brandKit: kit });
  } catch (error) {
    console.error('POST brand-kits failed:', error);
    res.status(500).json({ error: 'Failed to save brand kit.' });
  }
});

app.delete('/api/workspaces/:wsId/brand-kits/:kitId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const kitId = Number(req.params.kitId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    await db
      .delete(brandKits)
      .where(and(eq(brandKits.id, kitId), eq(brandKits.workspaceId, wsId)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE brand-kits failed:', error);
    res.status(500).json({ error: 'Failed to delete brand kit.' });
  }
});

// Forms CRUD
app.get('/api/workspaces/:wsId/forms', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (!canViewWorkspace(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const formsList = await listWorkspaceForms(wsId, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
    });

    const recentAudit = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        detailsJson: auditLogs.detailsJson,
        createdAt: auditLogs.createdAt,
        formId: auditLogs.formId,
      })
      .from(auditLogs)
      .where(eq(auditLogs.workspaceId, wsId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(12);

    res.json({ forms: formsList, recentActivity: recentAudit, role });
  } catch (error) {
    console.error('GET forms failed:', error);
    res.status(500).json({ error: 'Failed to load forms.' });
  }
});

app.post('/api/workspaces/:wsId/forms', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'You do not have permission to create forms in this workspace.' });
      return;
    }

    let config: FormConfig;
    let category = String(req.body?.category || 'General');

    if (typeof req.body?.templateId === 'string') {
      const tpl = STARTER_TEMPLATES.find((t) => t.id === req.body.templateId);
      if (!tpl) {
        res.status(400).json({ error: 'Template not found.' });
        return;
      }
      config = structuredClone(tpl.config);
      category = tpl.category;
    } else if (req.body?.config && typeof req.body.config === 'object') {
      config = req.body.config as FormConfig;
    } else {
      config = createBlankFormConfig(String(req.body?.title || 'Untitled Registration Form'));
    }

    if (req.body?.title && typeof req.body.title === 'string' && req.body.title.trim()) {
      config.title = req.body.title.trim();
    }

    const slug = await generateUniqueFormSlug(config.title);
    const [created] = await db
      .insert(forms)
      .values({
        workspaceId: wsId,
        slug,
        title: config.title,
        description: config.description || '',
        category,
        status: 'draft',
        draftConfigJson: config,
        publishedVersionNumber: 0,
        hasUnpublishedChanges: false,
        createdById: user.id,
      })
      .returning();

    await logAuditEvent({
      workspaceId: wsId,
      formId: created.id,
      userId: user.id,
      action: 'form.created',
      details: { title: created.title, category },
    });

    res.status(201).json({ form: mapFormRow(created) });
  } catch (error) {
    console.error('POST forms failed:', error);
    res.status(500).json({ error: 'Failed to create form.' });
  }
});

app.get('/api/forms/:formId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canViewWorkspace(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    res.json({ form: mapFormRow(row), role });
  } catch (error) {
    console.error('GET form failed:', error);
    res.status(500).json({ error: 'Failed to load form.' });
  }
});

app.patch('/api/forms/:formId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'Only owners and editors can modify forms.' });
      return;
    }

    const patch: Partial<typeof forms.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (req.body?.draftConfig && typeof req.body.draftConfig === 'object') {
      const nextConfig = req.body.draftConfig as FormConfig;
      // Server-side validation of Smart Action URLs (block unsafe schemes immediately on save)
      if (Array.isArray(nextConfig.smartActions)) {
        for (const action of nextConfig.smartActions) {
          if (action.destination && action.destination.trim()) {
            const urlCheck = validateSmartActionUrl(action.destination);
            if (!urlCheck.valid && /javascript:|data:|vbscript:|file:/i.test(action.destination)) {
              res.status(400).json({
                error: `Unsafe destination blocked for "${action.internalName || action.label}": ${urlCheck.error}`,
              });
              return;
            }
          }
        }
      }
      patch.draftConfigJson = nextConfig;
      patch.title = (nextConfig.title || row.title).slice(0, 180);
      patch.description = (nextConfig.description || '').slice(0, 800);
      if (row.publishedVersionId) {
        patch.hasUnpublishedChanges = true;
      }
    }

    if (typeof req.body?.category === 'string') {
      patch.category = req.body.category.slice(0, 60);
    }

    if (typeof req.body?.status === 'string') {
      if (['draft', 'published', 'paused', 'closed', 'archived'].includes(req.body.status)) {
        if (req.body.status === 'published' && !row.publishedVersionId) {
          res.status(400).json({ error: 'Publish the form first before setting status to published.' });
          return;
        }
        patch.status = req.body.status;
      }
    }

    if (req.body?.responseLimit !== undefined) {
      if (req.body.responseLimit === null || req.body.responseLimit === '') {
        patch.responseLimit = null;
      } else {
        const limitNum = Number(req.body.responseLimit);
        if (Number.isInteger(limitNum) && limitNum > 0) {
          patch.responseLimit = limitNum;
        }
      }
    }

    if (req.body?.deadlineAt !== undefined) {
      if (!req.body.deadlineAt) {
        patch.deadlineAt = null;
      } else {
        const d = new Date(req.body.deadlineAt);
        if (!Number.isNaN(d.getTime())) patch.deadlineAt = d;
      }
    }

    const [updated] = await db.update(forms).set(patch).where(eq(forms.id, formId)).returning();
    res.json({ form: mapFormRow(updated) });
  } catch (error) {
    console.error('PATCH form failed:', error);
    res.status(500).json({ error: 'Failed to save changes.' });
  }
});

app.post('/api/forms/:formId/publish', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'Only owners and editors can publish forms.' });
      return;
    }

    const config = (req.body?.draftConfig as FormConfig | undefined) ?? row.draftConfigJson;
    if (!config.fields || config.fields.filter((f) => f.type !== 'section').length === 0) {
      res.status(400).json({ error: 'Add at least one question before publishing.' });
      return;
    }

    const cycleErrors = detectLogicCycles(config.logicRules || []);
    if (cycleErrors.length > 0) {
      res.status(400).json({ error: cycleErrors[0], details: cycleErrors });
      return;
    }

    const actionErrors = validateSmartActionsForPublish(
      config.smartActions || [],
      Boolean(config.hideAllSmartActions),
    );
    if (actionErrors.length > 0) {
      res.status(400).json({ error: actionErrors[0], details: actionErrors });
      return;
    }

    const nextVersion = row.publishedVersionNumber + 1;
    const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 200) : null;

    const updated = await db.transaction(async (tx) => {
      const [ver] = await tx
        .insert(formVersions)
        .values({
          formId: row.id,
          versionNumber: nextVersion,
          snapshotJson: config,
          note: note || `Version ${nextVersion} published`,
          publishedById: user.id,
        })
        .returning();

      const [savedForm] = await tx
        .update(forms)
        .set({
          title: config.title || row.title,
          description: config.description || '',
          draftConfigJson: config,
          status: 'published',
          publishedVersionId: ver.id,
          publishedVersionNumber: nextVersion,
          hasUnpublishedChanges: false,
          updatedAt: new Date(),
        })
        .where(eq(forms.id, row.id))
        .returning();

      return savedForm;
    });

    await logAuditEvent({
      workspaceId: row.workspaceId,
      formId: row.id,
      userId: user.id,
      action: 'form.published',
      details: { versionNumber: nextVersion, title: updated.title },
    });

    res.json({ form: mapFormRow(updated) });
  } catch (error) {
    console.error('Publish failed:', error);
    res.status(500).json({ error: 'Failed to publish form.' });
  }
});

app.post('/api/forms/:formId/duplicate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const copyConfig = structuredClone(row.draftConfigJson);
    copyConfig.title = `${copyConfig.title} (Copy)`;
    const slug = await generateUniqueFormSlug(copyConfig.title);

    const [created] = await db
      .insert(forms)
      .values({
        workspaceId: row.workspaceId,
        slug,
        title: copyConfig.title,
        description: copyConfig.description,
        category: row.category,
        status: 'draft',
        draftConfigJson: copyConfig,
        publishedVersionNumber: 0,
        hasUnpublishedChanges: false,
        createdById: user.id,
      })
      .returning();

    await logAuditEvent({
      workspaceId: row.workspaceId,
      formId: created.id,
      userId: user.id,
      action: 'form.duplicated',
      details: { sourceFormId: row.id, title: created.title },
    });

    res.status(201).json({ form: mapFormRow(created) });
  } catch (error) {
    console.error('Duplicate failed:', error);
    res.status(500).json({ error: 'Failed to duplicate form.' });
  }
});

app.delete('/api/forms/:formId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (role !== 'owner' && role !== 'editor') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    await db.delete(forms).where(eq(forms.id, formId));
    await logAuditEvent({
      workspaceId: row.workspaceId,
      userId: user.id,
      action: 'form.deleted',
      details: { title: row.title },
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete form failed:', error);
    res.status(500).json({ error: 'Failed to delete form.' });
  }
});

app.get('/api/forms/:formId/versions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canViewWorkspace(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const vers = await db
      .select({
        id: formVersions.id,
        formId: formVersions.formId,
        versionNumber: formVersions.versionNumber,
        note: formVersions.note,
        publishedAt: formVersions.publishedAt,
        publishedByEmail: users.email,
      })
      .from(formVersions)
      .leftJoin(users, eq(formVersions.publishedById, users.id))
      .where(eq(formVersions.formId, formId))
      .orderBy(desc(formVersions.versionNumber));

    res.json({
      versions: vers.map((v) => ({
        ...v,
        publishedAt: v.publishedAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET versions failed:', error);
    res.status(500).json({ error: 'Failed to load version history.' });
  }
});

app.post('/api/forms/:formId/versions/:versionId/restore', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const versionId = Number(req.params.versionId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const [ver] = await db
      .select()
      .from(formVersions)
      .where(and(eq(formVersions.id, versionId), eq(formVersions.formId, formId)))
      .limit(1);

    if (!ver) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }

    const [updated] = await db
      .update(forms)
      .set({
        draftConfigJson: ver.snapshotJson,
        title: ver.snapshotJson.title,
        description: ver.snapshotJson.description,
        hasUnpublishedChanges: true,
        updatedAt: new Date(),
      })
      .where(eq(forms.id, formId))
      .returning();

    res.json({ form: mapFormRow(updated) });
  } catch (error) {
    console.error('Restore version failed:', error);
    res.status(500).json({ error: 'Failed to restore version.' });
  }
});

// Responses & Analytics
app.get('/api/forms/:formId/analytics', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canViewWorkspace(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const analytics = await computeFormAnalytics(row);
    res.json(analytics);
  } catch (error) {
    console.error('GET analytics failed:', error);
    res.status(500).json({ error: 'Failed to load analytics.' });
  }
});

app.get('/api/forms/:formId/responses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canViewWorkspace(role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize || 25)));

    const allRows = await db
      .select()
      .from(responses)
      .where(eq(responses.formId, formId))
      .orderBy(desc(responses.submittedAt));

    const filtered = search
      ? allRows.filter((r) => {
          const blob = JSON.stringify(r.answersJson).toLowerCase();
          return (
            blob.includes(search) ||
            (r.respondentName || '').toLowerCase().includes(search) ||
            (r.respondentEmail || '').toLowerCase().includes(search)
          );
        })
      : allRows;

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * pageSize, page * pageSize).map((r) => ({
      id: r.id,
      formId: r.formId,
      versionNumber: r.versionNumber,
      answers: r.answersJson,
      respondentName: r.respondentName,
      respondentEmail: r.respondentEmail,
      submittedAt: r.submittedAt.toISOString(),
    }));

    res.json({ responses: paged, total, page, pageSize, role });
  } catch (error) {
    console.error('GET responses failed:', error);
    res.status(500).json({ error: 'Failed to load responses.' });
  }
});

app.patch('/api/forms/:formId/responses/:respId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const respId = Number(req.params.respId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canManageResponses(role)) {
      res.status(403).json({ error: 'You do not have permission to edit responses.' });
      return;
    }

    if (!req.body?.answers || typeof req.body.answers !== 'object') {
      res.status(400).json({ error: 'Invalid answers object.' });
      return;
    }

    const [updated] = await db
      .update(responses)
      .set({ answersJson: req.body.answers })
      .where(and(eq(responses.id, respId), eq(responses.formId, formId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Response not found.' });
      return;
    }

    await logAuditEvent({
      workspaceId: row.workspaceId,
      formId: row.id,
      userId: user.id,
      action: 'response.edited',
      details: { responseId: respId },
    });

    res.json({
      response: {
        id: updated.id,
        formId: updated.formId,
        versionNumber: updated.versionNumber,
        answers: updated.answersJson,
        respondentName: updated.respondentName,
        respondentEmail: updated.respondentEmail,
        submittedAt: updated.submittedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('PATCH response failed:', error);
    res.status(500).json({ error: 'Failed to update response.' });
  }
});

app.delete('/api/forms/:formId/responses/:respId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const respId = Number(req.params.respId);
    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canManageResponses(role)) {
      res.status(403).json({ error: 'You do not have permission to delete responses.' });
      return;
    }

    await db.transaction(async (tx) => {
      const deleted = await tx
        .delete(responses)
        .where(and(eq(responses.id, respId), eq(responses.formId, formId)))
        .returning({ id: responses.id });
      if (deleted.length > 0) {
        await tx
          .update(forms)
          .set({ responseCount: sql`GREATEST(0, ${forms.responseCount} - 1)` })
          .where(eq(forms.id, formId));
      }
    });

    await logAuditEvent({
      workspaceId: row.workspaceId,
      formId: row.id,
      userId: user.id,
      action: 'response.deleted',
      details: { responseId: respId },
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE response failed:', error);
    res.status(500).json({ error: 'Failed to delete response.' });
  }
});

// Safe CSV & XLSX export (preserves leading zeros + prevents spreadsheet formula injection)
app.get('/api/forms/:formId/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const formId = Number(req.params.formId);
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const [row] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }

    const role = await getUserWorkspaceRole(row.workspaceId, user.id, user.email);
    if (!canManageResponses(role)) {
      res.status(403).json({ error: 'You do not have permission to export responses.' });
      return;
    }

    const fields = row.draftConfigJson.fields.filter((f) => f.type !== 'section');
    const allRows = await db
      .select()
      .from(responses)
      .where(eq(responses.formId, formId))
      .orderBy(desc(responses.submittedAt));

    const filtered = search
      ? allRows.filter((r) => JSON.stringify(r.answersJson).toLowerCase().includes(search))
      : allRows;

    const safeFileName = row.slug.replace(/[^a-z0-9-_]/gi, '_');

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Responses');
      const headers = ['Response ID', 'Submitted At', 'Form Version', ...fields.map((f) => f.label)];
      sheet.addRow(headers);
      sheet.getRow(1).font = { bold: true };

      for (const r of filtered) {
        const values = [
          String(r.id),
          r.submittedAt.toISOString(),
          `v${r.versionNumber}`,
          ...fields.map((f) => sanitizeSpreadsheetCell(r.answersJson[f.id])),
        ];
        const added = sheet.addRow(values);
        // Force text format (@) so phone numbers and leading zeros are preserved in Excel
        added.eachCell((cell) => {
          cell.numFmt = '@';
        });
      }

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}-responses.xlsx"`);
      await workbook.xlsx.write(res);
      res.end();
      return;
    }

    const headerRow = ['Response ID', 'Submitted At', 'Form Version', ...fields.map((f) => f.label)]
      .map(escapeCsvCell)
      .join(',');
    const dataRows = filtered.map((r) =>
      [
        r.id,
        r.submittedAt.toISOString(),
        `v${r.versionNumber}`,
        ...fields.map((f) => r.answersJson[f.id]),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csvContent = `\uFEFF${[headerRow, ...dataRows].join('\r\n')}`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}-responses.csv"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Export failed:', error);
    res.status(500).json({ error: 'Failed to export responses.' });
  }
});

// AI Form Generator (Server-side @google/genai Interactions API)
app.post('/api/ai/generate-form', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ prompt: z.string().trim().min(8).max(1500) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please describe the form you want to create (at least 8 characters).' });
      return;
    }

    const generated = await generateFormDraftFromPrompt(parsed.data.prompt);
    res.json(generated);
  } catch (error) {
    console.error('AI form generation error:', error);
    const message = error instanceof Error ? error.message : 'Unable to generate form draft right now.';
    res.status(500).json({ error: message });
  }
});

// Persistent Image Asset Upload & Public Serving
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_ASSET_BYTES = 5 * 1024 * 1024; // 5 MB decoded limit

app.post('/api/workspaces/:wsId/assets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { user } = await resolveCurrentUser(req);
    const wsId = Number(req.params.wsId);
    const role = await getUserWorkspaceRole(wsId, user.id, user.email);
    if (!canEditForms(role)) {
      res.status(403).json({ error: 'Only owners and editors can upload images.' });
      return;
    }

    const parsed = z
      .object({
        filename: z.string().trim().min(1).max(160),
        mimeType: z.string().trim(),
        dataBase64: z.string().min(16),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image upload payload.' });
      return;
    }

    if (!ALLOWED_IMAGE_MIMES.has(parsed.data.mimeType)) {
      res.status(400).json({ error: 'Only PNG, JPG, WebP, and GIF images are supported.' });
      return;
    }

    const buffer = Buffer.from(parsed.data.dataBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_ASSET_BYTES) {
      res.status(400).json({ error: 'Image must be between 1 byte and 5 MB.' });
      return;
    }

    const safeName = parsed.data.filename.replace(/[^\w.\-() ]+/g, '_').slice(0, 120);
    const [asset] = await db
      .insert(uploadedAssets)
      .values({
        workspaceId: wsId,
        filename: safeName,
        mimeType: parsed.data.mimeType,
        dataBase64: parsed.data.dataBase64,
        sizeBytes: buffer.length,
      })
      .returning({ id: uploadedAssets.id, filename: uploadedAssets.filename, mimeType: uploadedAssets.mimeType, sizeBytes: uploadedAssets.sizeBytes });

    res.status(201).json({
      ...asset,
      url: `/api/assets/${asset.id}`,
    });
  } catch (error) {
    console.error('Asset upload failed:', error);
    res.status(500).json({ error: 'Failed to upload image.' });
  }
});

app.get('/api/assets/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).send('Invalid asset id');
      return;
    }

    const [asset] = await db
      .select({
        mimeType: uploadedAssets.mimeType,
        dataBase64: uploadedAssets.dataBase64,
      })
      .from(uploadedAssets)
      .where(eq(uploadedAssets.id, id))
      .limit(1);

    if (!asset) {
      res.status(404).send('Image not found');
      return;
    }

    const buf = Buffer.from(asset.dataBase64, 'base64');
    res.setHeader('Content-Type', ALLOWED_IMAGE_MIMES.has(asset.mimeType) ? asset.mimeType : 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  } catch (error) {
    console.error('Asset fetch failed:', error);
    res.status(500).send('Unable to load image');
  }
});

// ==========================================
// VITE / STATIC SERVING
// ==========================================
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pull Up server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Pull Up server:', err);
  process.exit(1);
});
