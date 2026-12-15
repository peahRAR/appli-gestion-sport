import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AdminRoleGuard } from '../common/guard/admin.guard';
import { SuperadminRoleGuard } from '../common/guard/super-admin.guard';
import { DisciplineService } from './discipline.service';
import { DISCIPLINE_RULES, DisciplineEventType } from './discipline.rules';

const LOG_TYPES: DisciplineEventType[] = ['late_cancel', 'no_show', 'penalty_end'];

@Controller('discipline')
export class DisciplineController {
  constructor(private readonly disciplineService: DisciplineService) { }

  /** Règles en vigueur, pour les afficher côté front sans les dupliquer. */
  @Get('rules')
  rules() {
    return DISCIPLINE_RULES;
  }

  /** Mes croix, ma pénalité éventuelle et mes droits. */
  @Get('me')
  async me(@Request() req) {
    const [report, canMarkAbsence] = await Promise.all([
      this.disciplineService.getReport(req.user.id),
      this.disciplineService.canMarkAbsence(req.user),
    ]);
    return { ...report, canMarkAbsence };
  }

  @UseGuards(AdminRoleGuard)
  @Get('logs')
  logs(
    @Query('type') type?: string,
    @Query('before') before?: string,
  ) {
    if (type && !LOG_TYPES.includes(type as DisciplineEventType)) {
      throw new BadRequestException('Type de journal inconnu.');
    }
    const beforeId = before ? Number(before) : undefined;
    if (before && !Number.isInteger(beforeId)) {
      throw new BadRequestException('Paramètre « before » invalide.');
    }
    return this.disciplineService.listLogs({ type: type as DisciplineEventType, before: beforeId });
  }

  @UseGuards(AdminRoleGuard)
  @Get('sanctioned')
  sanctioned() {
    return this.disciplineService.listSanctioned();
  }

  @UseGuards(AdminRoleGuard)
  @Get('users/:id')
  userReport(@Param('id', ParseUUIDPipe) id: string) {
    return this.disciplineService.getReport(id);
  }

  /** Délégation du droit de signaler les absences — Super Admin uniquement. */
  @UseGuards(SuperadminRoleGuard)
  @Patch('users/:id/absence-permission')
  async setAbsencePermission(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { enabled?: unknown },
  ) {
    if (typeof body?.enabled !== 'boolean') {
      throw new BadRequestException('« enabled » doit être true ou false.');
    }
    await this.disciplineService.setAbsencePermission(id, body.enabled);
    return { canMarkAbsence: body.enabled };
  }
}
