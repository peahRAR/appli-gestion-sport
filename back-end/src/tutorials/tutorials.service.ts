import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '../users/entities/users.entity';
import { TutorialCategory } from './tutorial-category.entity';
import { TutorialTechnique } from './tutorial-technique.entity';
import { TutorialFavorite } from './tutorial-favorite.entity';
import {
  CategoryInput,
  TechniqueInput,
  assertSameIds,
  assertTimeRange,
} from './tutorial.input';

@Injectable()
export class TutorialsService {
  constructor(private readonly dataSource: DataSource) { }

  /** Super Admin, ou personne à qui il a donné le droit (tutoriel uniquement). */
  async canEdit(user: { id?: string; role?: number } | undefined): Promise<boolean> {
    if (user?.role === 2) return true;
    if (!user?.id) return false;
    const row = await this.dataSource.manager.findOne(User, {
      where: { id: user.id },
      select: ['id', 'can_edit_tutorials'],
    });
    return !!row?.can_edit_tutorials;
  }

  async setEditorPermission(userId: string, enabled: boolean): Promise<void> {
    const res = await this.dataSource.manager.update(User, { id: userId }, { can_edit_tutorials: enabled });
    if (!res.affected) throw new NotFoundException('Utilisateur introuvable');
  }

  async list() {
    const em = this.dataSource.manager;
    const [categories, techniques] = await Promise.all([
      em.find(TutorialCategory, { order: { position: 'ASC', id: 'ASC' } }),
      em.find(TutorialTechnique, { order: { position: 'ASC', id: 'ASC' } }),
    ]);
    return categories.map(c => ({
      id: c.id,
      name: c.name,
      color: c.color,
      techniques: techniques
        .filter(t => t.categoryId === c.id)
        .map(({ id, name, theme, label, youtubeId, startSeconds, endSeconds, categoryId }) =>
          ({ id, name, theme, label, youtubeId, startSeconds, endSeconds, categoryId })),
    }));
  }

  // ---------- Favoris (chaque membre, pour lui-même) ----------

  async favoriteIds(userId: string): Promise<number[]> {
    const rows = await this.dataSource.manager.find(TutorialFavorite, {
      where: { userId },
      select: ['techniqueId'],
      order: { createdAt: 'ASC' },
    });
    return rows.map(r => r.techniqueId);
  }

  async setFavorite(userId: string, techniqueId: number, favorite: boolean): Promise<void> {
    const em = this.dataSource.manager;
    if (!favorite) {
      await em.delete(TutorialFavorite, { userId, techniqueId });
      return;
    }
    if (!(await em.exists(TutorialTechnique, { where: { id: techniqueId } }))) {
      throw new NotFoundException('Technique introuvable');
    }
    // Idempotent : un double appui ne crée pas de doublon ni d'erreur.
    await em
      .createQueryBuilder()
      .insert()
      .into(TutorialFavorite)
      .values({ userId, techniqueId })
      .orIgnore()
      .execute();
  }

  // ---------- Catégories ----------

  async createCategory(input: CategoryInput) {
    const em = this.dataSource.manager;
    const max = await em
      .createQueryBuilder(TutorialCategory, 'c')
      .select('COALESCE(MAX(c.position), -1)', 'max')
      .getRawOne<{ max: number }>();
    const saved = await em.save(TutorialCategory, em.create(TutorialCategory, {
      name: input.name,
      color: input.color ?? null,
      position: Number(max?.max ?? -1) + 1,
    }));
    return { id: saved.id, name: saved.name, color: saved.color, techniques: [] };
  }

  async updateCategory(id: number, input: CategoryInput) {
    const em = this.dataSource.manager;
    const cat = await em.findOne(TutorialCategory, { where: { id } });
    if (!cat) throw new NotFoundException('Catégorie introuvable');
    Object.assign(cat, input);
    await em.save(cat);
    return { id: cat.id, name: cat.name, color: cat.color };
  }

  async deleteCategory(id: number) {
    const em = this.dataSource.manager;
    const cat = await em.findOne(TutorialCategory, { where: { id } });
    if (!cat) throw new NotFoundException('Catégorie introuvable');
    const count = await em.count(TutorialTechnique, { where: { categoryId: id } });
    if (count > 0) {
      throw new ConflictException(
        count > 1
          ? `Cette catégorie contient encore ${count} techniques : déplace-les ou supprime-les d'abord.`
          : `Cette catégorie contient encore 1 technique : déplace-la ou supprime-la d'abord.`,
      );
    }
    await em.delete(TutorialCategory, { id });
  }

  async reorderCategories(ids: unknown) {
    await this.dataSource.transaction(async em => {
      const existing = (await em.find(TutorialCategory, { select: ['id'], lock: { mode: 'pessimistic_write' } })).map(c => c.id);
      const ordered = assertSameIds(ids, existing);
      for (const [position, id] of ordered.entries()) await em.update(TutorialCategory, { id }, { position });
    });
  }

  // ---------- Techniques ----------

  private async nextTechniquePosition(em: EntityManager, categoryId: number): Promise<number> {
    const max = await em
      .createQueryBuilder(TutorialTechnique, 't')
      .select('COALESCE(MAX(t.position), -1)', 'max')
      .where('t.categoryId = :categoryId', { categoryId })
      .getRawOne<{ max: number }>();
    return Number(max?.max ?? -1) + 1;
  }

  private async assertCategory(em: EntityManager, categoryId: number) {
    if (!(await em.exists(TutorialCategory, { where: { id: categoryId } }))) {
      throw new NotFoundException('Catégorie introuvable');
    }
  }

  async createTechnique(input: TechniqueInput, actorId: string) {
    const em = this.dataSource.manager;
    await this.assertCategory(em, input.categoryId!);
    assertTimeRange(input.startSeconds ?? null, input.endSeconds ?? null);
    const saved = await em.save(TutorialTechnique, em.create(TutorialTechnique, {
      categoryId: input.categoryId,
      name: input.name,
      theme: input.theme ?? null,
      label: input.label ?? null,
      youtubeId: input.youtubeId,
      startSeconds: input.startSeconds ?? null,
      endSeconds: input.endSeconds ?? null,
      position: await this.nextTechniquePosition(em, input.categoryId!),
      updatedByUserId: actorId,
    }));
    return this.toDto(saved);
  }

  async updateTechnique(id: number, input: TechniqueInput, actorId: string) {
    const em = this.dataSource.manager;
    const t = await em.findOne(TutorialTechnique, { where: { id } });
    if (!t) throw new NotFoundException('Technique introuvable');
    if (input.categoryId !== undefined && input.categoryId !== t.categoryId) {
      await this.assertCategory(em, input.categoryId);
      t.position = await this.nextTechniquePosition(em, input.categoryId);
    }
    Object.assign(t, input, { updatedByUserId: actorId });
    assertTimeRange(t.startSeconds, t.endSeconds);
    await em.save(t);
    return this.toDto(t);
  }

  async deleteTechnique(id: number) {
    const res = await this.dataSource.manager.delete(TutorialTechnique, { id });
    if (!res.affected) throw new NotFoundException('Technique introuvable');
  }

  async reorderTechniques(categoryId: number, ids: unknown) {
    await this.dataSource.transaction(async em => {
      await this.assertCategory(em, categoryId);
      const existing = (await em.find(TutorialTechnique, {
        where: { categoryId },
        select: ['id'],
        lock: { mode: 'pessimistic_write' },
      })).map(t => t.id);
      const ordered = assertSameIds(ids, existing);
      for (const [position, id] of ordered.entries()) await em.update(TutorialTechnique, { id }, { position });
    });
  }

  private toDto(t: TutorialTechnique) {
    const { id, name, theme, label, youtubeId, startSeconds, endSeconds, categoryId } = t;
    return { id, name, theme, label, youtubeId, startSeconds, endSeconds, categoryId };
  }
}
