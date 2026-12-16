import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { SuperadminRoleGuard } from '../common/guard/super-admin.guard';
import { TutorialEditorGuard } from './tutorial-editor.guard';
import { TutorialsService } from './tutorials.service';
import { TUTORIAL_COLORS, parseCategoryInput, parseTechniqueInput } from './tutorial.input';

@Controller('tutorials')
export class TutorialsController {
  constructor(private readonly tutorials: TutorialsService) { }

  /** Tout membre connecté : le programme complet + son droit d'édition. */
  @Get()
  async list(@Request() req) {
    const [categories, canEdit, favoriteIds] = await Promise.all([
      this.tutorials.list(),
      this.tutorials.canEdit(req.user),
      this.tutorials.favoriteIds(req.user.id),
    ]);
    return { canEdit, colors: TUTORIAL_COLORS, categories, favoriteIds };
  }

  /** Favoris : tout membre connecté, uniquement pour lui-même. */
  @Put('techniques/:id/favorite')
  @HttpCode(204)
  addFavorite(@Param('id', ParseIntPipe) id: number, @Request() req) {
    return this.tutorials.setFavorite(req.user.id, id, true);
  }

  @Delete('techniques/:id/favorite')
  @HttpCode(204)
  removeFavorite(@Param('id', ParseIntPipe) id: number, @Request() req) {
    return this.tutorials.setFavorite(req.user.id, id, false);
  }

  // ---------- Catégories ----------

  @UseGuards(TutorialEditorGuard)
  @Post('categories')
  createCategory(@Body() body: any) {
    return this.tutorials.createCategory(parseCategoryInput(body, false));
  }

  // Déclarée avant `categories/:id` pour ne pas être captée par ParseIntPipe.
  @UseGuards(TutorialEditorGuard)
  @Put('categories/order')
  @HttpCode(204)
  reorderCategories(@Body() body: any) {
    return this.tutorials.reorderCategories(body?.ids);
  }

  @UseGuards(TutorialEditorGuard)
  @Patch('categories/:id')
  updateCategory(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.tutorials.updateCategory(id, parseCategoryInput(body, true));
  }

  @UseGuards(TutorialEditorGuard)
  @Delete('categories/:id')
  @HttpCode(204)
  deleteCategory(@Param('id', ParseIntPipe) id: number) {
    return this.tutorials.deleteCategory(id);
  }

  @UseGuards(TutorialEditorGuard)
  @Put('categories/:id/order')
  @HttpCode(204)
  reorderTechniques(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.tutorials.reorderTechniques(id, body?.ids);
  }

  // ---------- Techniques ----------

  @UseGuards(TutorialEditorGuard)
  @Post('techniques')
  createTechnique(@Body() body: any, @Request() req) {
    return this.tutorials.createTechnique(parseTechniqueInput(body, false), req.user.id);
  }

  @UseGuards(TutorialEditorGuard)
  @Patch('techniques/:id')
  updateTechnique(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Request() req) {
    return this.tutorials.updateTechnique(id, parseTechniqueInput(body, true), req.user.id);
  }

  @UseGuards(TutorialEditorGuard)
  @Delete('techniques/:id')
  @HttpCode(204)
  deleteTechnique(@Param('id', ParseIntPipe) id: number) {
    return this.tutorials.deleteTechnique(id);
  }

  // ---------- Droit d'édition : Super Admin uniquement ----------

  @UseGuards(SuperadminRoleGuard)
  @Patch('editors/:userId')
  async setEditor(@Param('userId', ParseUUIDPipe) userId: string, @Body() body: { enabled?: unknown }) {
    if (typeof body?.enabled !== 'boolean') {
      throw new BadRequestException('« enabled » doit être true ou false.');
    }
    await this.tutorials.setEditorPermission(userId, body.enabled);
    return { canEditTutorials: body.enabled };
  }
}
