import crypto from 'node:crypto';
import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  brandKits,
  formVersions,
  forms,
  responses,
  smartActionClicks,
  users,
  workspaceMembers,
  workspaces,
} from '../db/schema.ts';
import { STARTER_TEMPLATES } from '../lib/templates.ts';
import { slugify } from '../lib/validation.ts';
import type {
  FormAnalytics,
  FormConfig,
  FormRecord,
  FormStatus,
  WorkspaceRole,
  WorkspaceSummary,
} from '../types/pullup.ts';

function wrapDbError(label: string, err: unknown): never {
  console.error(`${label}:`, err);
  throw new Error('Database request failed. Please try again.', { cause: err });
}

export async function generateUniqueFormSlug(baseTitle: string): Promise<string> {
  const base = slugify(baseTitle);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

export async function generateUniqueWorkspaceSlug(name: string): Promise<string> {
  const base = slugify(name);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

export async function syncUserAndDefaultWorkspace(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string;
}) {
  try {
    const emailNormalized = (params.email || `${params.uid}@user.local`).toLowerCase();
    const [user] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: emailNormalized,
        displayName: params.displayName || null,
        photoUrl: params.photoUrl || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: emailNormalized,
          displayName: params.displayName || null,
          photoUrl: params.photoUrl || null,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Link any pending invitations matching this user's email
    await db
      .update(workspaceMembers)
      .set({ userId: user.id })
      .where(and(eq(workspaceMembers.email, emailNormalized), sql`${workspaceMembers.userId} IS NULL`));

    // Ensure user owns at least one workspace
    const existingMemberships = await getWorkspacesForUser(user.id, emailNormalized);
    if (existingMemberships.length === 0) {
      const wsName = params.displayName ? `${params.displayName.split(' ')[0]}'s Workspace` : 'Personal Workspace';
      const wsSlug = await generateUniqueWorkspaceSlug(wsName);
      const [ws] = await db
        .insert(workspaces)
        .values({ name: wsName, slug: wsSlug, ownerId: user.id })
        .returning();

      await db
        .insert(workspaceMembers)
        .values({
          workspaceId: ws.id,
          userId: user.id,
          email: emailNormalized,
          role: 'owner',
        })
        .onConflictDoNothing();

      // Seed the ECZ UNZA Campus Fellowship demo form + brand kit once on brand-new workspace creation
      const fellowship = STARTER_TEMPLATES[0];
      if (fellowship) {
        const formSlug = await generateUniqueFormSlug('ecz-unza-fellowship');
        const [seededForm] = await db
          .insert(forms)
          .values({
            workspaceId: ws.id,
            slug: formSlug,
            title: fellowship.config.title,
            description: fellowship.config.description,
            category: fellowship.category,
            status: 'published',
            draftConfigJson: fellowship.config,
            publishedVersionNumber: 1,
            hasUnpublishedChanges: false,
            createdById: user.id,
          })
          .returning();

        const [ver] = await db
          .insert(formVersions)
          .values({
            formId: seededForm.id,
            versionNumber: 1,
            snapshotJson: fellowship.config,
            note: 'Initial demo template published',
            publishedById: user.id,
          })
          .returning();

        await db
          .update(forms)
          .set({ publishedVersionId: ver.id })
          .where(eq(forms.id, seededForm.id));

        await db.insert(brandKits).values({
          workspaceId: ws.id,
          name: 'ECZ UNZA Navy Kit',
          logoUrl: '',
          primaryColor: '#1E3A8A',
          secondaryColor: '#0F172A',
          backgroundColor: '#081224',
          fontFamily: 'Plus Jakarta Sans',
          backgroundJson: {
            backgroundType: 'gradient',
            backgroundGradientFrom: '#081224',
            backgroundGradientTo: '#162947',
            backgroundGradientAngle: 145,
            backgroundImageUrl: '',
          },
        });
      }
    }

    const finalWorkspaces = await getWorkspacesForUser(user.id, emailNormalized);
    return { user, workspaces: finalWorkspaces };
  } catch (err) {
    wrapDbError('syncUserAndDefaultWorkspace failed', err);
  }
}

export async function getWorkspacesForUser(userId: number, email: string): Promise<WorkspaceSummary[]> {
  try {
    const rows = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        ownerId: workspaces.ownerId,
        createdAt: workspaces.createdAt,
        memberRole: workspaceMembers.role,
      })
      .from(workspaces)
      .leftJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.workspaceId, workspaces.id),
          or(eq(workspaceMembers.userId, userId), eq(workspaceMembers.email, email.toLowerCase())),
        ),
      )
      .where(
        or(
          eq(workspaces.ownerId, userId),
          eq(workspaceMembers.userId, userId),
          eq(workspaceMembers.email, email.toLowerCase()),
        ),
      )
      .orderBy(workspaces.createdAt);

    const seen = new Set<number>();
    const result: WorkspaceSummary[] = [];
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      result.push({
        id: r.id,
        name: r.name,
        slug: r.slug,
        ownerId: r.ownerId,
        role: r.ownerId === userId ? 'owner' : (r.memberRole ?? 'viewer'),
        createdAt: r.createdAt.toISOString(),
      });
    }
    return result;
  } catch (err) {
    wrapDbError('getWorkspacesForUser failed', err);
  }
}

export async function getUserWorkspaceRole(
  workspaceId: number,
  userId: number,
  email: string,
): Promise<WorkspaceRole | null> {
  try {
    const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId)).limit(1);
    if (!ws) return null;
    if (ws.ownerId === userId) return 'owner';

    const [member] = await db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          or(eq(workspaceMembers.userId, userId), eq(workspaceMembers.email, email.toLowerCase())),
        ),
      )
      .limit(1);

    return member ? member.role : null;
  } catch (err) {
    wrapDbError('getUserWorkspaceRole failed', err);
  }
}

export function canEditForms(role: WorkspaceRole | null): boolean {
  return role === 'owner' || role === 'editor';
}

export function canManageResponses(role: WorkspaceRole | null): boolean {
  return role === 'owner' || role === 'editor' || role === 'response_manager';
}

export function canViewWorkspace(role: WorkspaceRole | null): boolean {
  return role !== null;
}

export function mapFormRow(row: typeof forms.$inferSelect): FormRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    status: row.status as FormStatus,
    draftConfig: row.draftConfigJson,
    publishedVersionId: row.publishedVersionId,
    publishedVersionNumber: row.publishedVersionNumber,
    responseLimit: row.responseLimit,
    deadlineAt: row.deadlineAt ? row.deadlineAt.toISOString() : null,
    responseCount: row.responseCount,
    hasUnpublishedChanges: row.hasUnpublishedChanges,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function logAuditEvent(params: {
  workspaceId: number;
  formId?: number | null;
  userId?: number | null;
  action: string;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      formId: params.formId ?? null,
      userId: params.userId ?? null,
      action: params.action,
      detailsJson: params.details ?? {},
    });
  } catch (err) {
    console.error('Audit log insert failed (non-blocking):', err);
  }
}

export async function listWorkspaceForms(
  workspaceId: number,
  options: { search?: string; status?: string; sort?: string } = {},
): Promise<FormRecord[]> {
  try {
    const conditions = [eq(forms.workspaceId, workspaceId)];
    if (options.status && options.status !== 'all') {
      conditions.push(eq(forms.status, options.status));
    }
    if (options.search?.trim()) {
      const pattern = `%${options.search.trim()}%`;
      conditions.push(or(ilike(forms.title, pattern), ilike(forms.description, pattern), ilike(forms.category, pattern))!);
    }

    const orderByClause =
      options.sort === 'responses'
        ? desc(forms.responseCount)
        : options.sort === 'title'
          ? forms.title
          : desc(forms.updatedAt);

    const rows = await db
      .select()
      .from(forms)
      .where(and(...conditions))
      .orderBy(orderByClause);

    return rows.map(mapFormRow);
  } catch (err) {
    wrapDbError('listWorkspaceForms failed', err);
  }
}

export async function computeFormAnalytics(formRow: typeof forms.$inferSelect): Promise<FormAnalytics> {
  try {
    const respRows = await db
      .select()
      .from(responses)
      .where(eq(responses.formId, formRow.id))
      .orderBy(desc(responses.submittedAt));

    const totalResponses = respRows.length;
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const responsesLast7Days = respRows.filter((r) => now - r.submittedAt.getTime() <= sevenDaysMs).length;

    // 14-day trend
    const trendMap = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * 24 * 60 * 60 * 1000);
      trendMap.set(d.toISOString().slice(0, 10), 0);
    }
    for (const r of respRows) {
      const key = r.submittedAt.toISOString().slice(0, 10);
      if (trendMap.has(key)) {
        trendMap.set(key, (trendMap.get(key) ?? 0) + 1);
      }
    }
    const dailyTrend = Array.from(trendMap.entries()).map(([date, count]) => ({ date, count }));

    // Field summaries from active config (published snapshot if available, else draft)
    let config: FormConfig = formRow.draftConfigJson;
    if (formRow.publishedVersionId) {
      const [ver] = await db
        .select()
        .from(formVersions)
        .where(eq(formVersions.id, formRow.publishedVersionId))
        .limit(1);
      if (ver) config = ver.snapshotJson;
    }

    const fieldSummaries = config.fields
      .filter((f) => f.type !== 'section')
      .map((field) => {
        let answeredCount = 0;
        const counts = new Map<string, number>();
        let ratingSum = 0;
        let ratingCount = 0;

        for (const row of respRows) {
          const val = row.answersJson[field.id];
          if (val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0)) {
            continue;
          }
          answeredCount++;

          if (field.type === 'rating' || field.type === 'slider' || field.type === 'number') {
            const num = Number(val);
            if (!Number.isNaN(num)) {
              ratingSum += num;
              ratingCount++;
            }
          } else if (field.type === 'checkboxes' && Array.isArray(val)) {
            for (const item of val) {
              const k = String(item);
              counts.set(k, (counts.get(k) ?? 0) + 1);
            }
          } else if (
            field.type === 'multiple_choice' ||
            field.type === 'dropdown' ||
            field.type === 'image_choice' ||
            field.type === 'consent'
          ) {
            const k = field.type === 'consent' ? (val === true ? 'Accepted' : 'Declined') : String(val);
            counts.set(k, (counts.get(k) ?? 0) + 1);
          }
        }

        const options =
          counts.size > 0
            ? Array.from(counts.entries())
                .map(([label, count]) => ({
                  label,
                  count,
                  percentage: answeredCount > 0 ? Math.round((count / answeredCount) * 100) : 0,
                }))
                .sort((a, b) => b.count - a.count)
            : undefined;

        return {
          fieldId: field.id,
          label: field.label,
          type: field.type,
          answeredCount,
          options,
          averageRating: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : undefined,
        };
      });

    // Aggregate Smart Action click stats
    const actionIds = formRow.draftConfigJson.smartActions.map((a) => a.id);
    const clickRows =
      actionIds.length > 0
        ? await db
            .select()
            .from(smartActionClicks)
            .where(and(eq(smartActionClicks.formId, formRow.id), inArray(smartActionClicks.actionId, actionIds)))
        : [];

    const smartActionStats = formRow.draftConfigJson.smartActions.map((action) => {
      const matching = clickRows.filter((c) => c.actionId === action.id);
      const byPlacement: Record<string, number> = {};
      for (const c of matching) {
        byPlacement[c.placement] = (byPlacement[c.placement] ?? 0) + 1;
      }
      const clicks = matching.length;
      const canCalcCtr = action.placements.includes('confirmation') && totalResponses > 0;
      return {
        actionId: action.id,
        internalName: action.internalName,
        label: action.label,
        placements: action.placements,
        analyticsEnabled: action.analyticsEnabled,
        clicks,
        ctr: canCalcCtr ? Math.round((clicks / totalResponses) * 1000) / 10 : null,
        byPlacement,
      };
    });

    return {
      totalResponses,
      responsesLast7Days,
      dailyTrend,
      fieldSummaries,
      smartActionStats,
    };
  } catch (err) {
    wrapDbError('computeFormAnalytics failed', err);
  }
}
